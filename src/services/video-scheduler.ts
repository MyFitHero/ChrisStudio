import { ScheduledVideo } from '../types/scheduler.js';
import { SchedulerDatabase } from './scheduler-db.js';
import { ProductionDirector } from '../studio/production-director.js';
import { TopicGenerator } from './topic-generator.js';
import { channels } from '../config/channels.js';
import { readFile } from 'fs/promises';
import logger from '../utils/logger.js';

export class VideoScheduler {
  private db: SchedulerDatabase;
  private director: ProductionDirector;
  private topicGenerator: TopicGenerator;
  private checkInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.db = new SchedulerDatabase();
    this.director = new ProductionDirector();
    this.topicGenerator = new TopicGenerator();
  }

  // Start the scheduler (check every minute)
  start() {
    if (this.checkInterval) return;
    
    console.log('📅 Video Scheduler started');
    this.checkInterval = setInterval(() => this.checkSchedule(), 60 * 1000);
    
    // Check immediately on start
    this.checkSchedule();
  }

  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log('📅 Video Scheduler stopped');
    }
  }

  private async checkSchedule() {
    const now = new Date();
    const pendingVideos = await this.db.getVideosByStatus('pending');
    
    for (const video of pendingVideos) {
      // Check if it's time to generate this video
      if (video.scheduledDate <= now) {
        console.log(`🎬 Starting scheduled generation: ${video.topic}`);
        this.generateScheduledVideo(video);
      }
    }
  }

  private async generateScheduledVideo(video: ScheduledVideo) {
    try {
      await this.db.updateVideo(video.id, { status: 'generating' });

      const channel = channels[video.channelId];
      if (!channel) {
        throw new Error(`Channel not found: ${video.channelId}`);
      }

      // The whole studio runs; the video still waits for Christophe's approval before any upload.
      const outcome = await this.director.produce(channel, { topic: video.topic });
      if (outcome.status !== 'awaiting_approval' || !outcome.videoPath) {
        throw new Error(`Production ${outcome.projectId} ${outcome.status}: ${outcome.reason ?? 'see its review packet'}`);
      }

      const packaging = JSON.parse(await readFile(`./output/meta/${outcome.projectId}.youtube.json`, 'utf-8')) as {
        title: string;
        description: string;
        tags: string[];
      };
      await this.db.updateVideo(video.id, {
        status: 'ready',
        videoPath: outcome.videoPath,
        scriptPath: `./output/scripts/${outcome.projectId}.json`,
        audioPath: `./output/audio/${outcome.projectId}.mp3`,
        metadata: {
          title: packaging.title,
          description: packaging.description,
          tags: packaging.tags,
          seoScore: 0,
          trendingKeywords: []
        }
      });
      logger.info({ projectId: outcome.projectId }, 'Scheduled production awaiting approval');
    } catch (error: any) {
      console.error(`❌ Failed to generate scheduled video:`, error);
      await this.db.updateVideo(video.id, {
        status: 'failed',
        error: error.message
      });
    }
  }

  // Generate schedule for next N weeks
  async generateSchedule(weeksAhead: number = 4) {
    const schedules = await this.db.getSchedules();
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    
    for (let week = 0; week < weeksAhead; week++) {
      for (const schedule of schedules) {
        if (!schedule.enabled) continue;
        
        // Calculate date for this schedule
        const targetDate = new Date(startDate);
        targetDate.setDate(startDate.getDate() + (week * 7) + schedule.weekday);
        
        const [hours, minutes] = schedule.time.split(':');
        targetDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        
        // Skip if already passed
        if (targetDate < new Date()) continue;
        
        // Check if already scheduled
        const existing = await this.db.getVideosByDateRange(targetDate, targetDate);
        if (existing.some(v => v.channelId === schedule.channelId)) {
          continue;
        }
        
        // Generate topic using AI
        const channel = channels[schedule.channelId];
        if (!channel) {
          logger.warn({ channelId: schedule.channelId }, 'Channel not found, skipping');
          continue;
        }
        
        // Get previous topics to avoid repetition
        const allVideos = await this.db.getVideos();
        const previousTopics = allVideos
          .filter(v => v.channelId === schedule.channelId)
          .map(v => v.topic);
        
        const topic = await this.topicGenerator.generateTopic(channel, previousTopics);
        logger.info({ channelId: schedule.channelId, topic, date: targetDate }, 'Auto-generated topic');
        
        // Create scheduled video
        const scheduledVideo: ScheduledVideo = {
          id: `${schedule.channelId}-${targetDate.getTime()}`,
          channelId: schedule.channelId,
          topic,
          scheduledDate: targetDate,
          status: 'pending',
          createdAt: new Date()
        };
        
        await this.db.addVideo(scheduledVideo);
        console.log(`📅 Scheduled: ${topic} for ${targetDate.toLocaleString()}`);
      }
    }
  }

  /**
   * Generate topic suggestions for a channel
   */
  async generateTopicSuggestions(channelId: string, count: number = 5) {
    const channel = channels[channelId];
    if (!channel) {
      throw new Error(`Channel not found: ${channelId}`);
    }
    
    const allVideos = await this.db.getVideos();
    const previousTopics = allVideos
      .filter(v => v.channelId === channelId)
      .map(v => v.topic);
    
    return this.topicGenerator.generateTopicSuggestions(channel, count, previousTopics);
  }

  // Get upcoming schedule
  async getUpcomingVideos(days: number = 30): Promise<ScheduledVideo[]> {
    const end = new Date();
    end.setDate(end.getDate() + days);
    
    return this.db.getVideosByDateRange(new Date(), end);
  }

  // Manually schedule a video
  async scheduleVideo(channelId: string, topic: string, date: Date): Promise<ScheduledVideo> {
    const video: ScheduledVideo = {
      id: `${channelId}-${date.getTime()}-${Date.now()}`,
      channelId,
      topic,
      scheduledDate: date,
      status: 'pending',
      createdAt: new Date()
    };
    
    await this.db.addVideo(video);
    return video;
  }
}
