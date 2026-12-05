import { ScheduledVideo, VideoSchedule } from '../types/scheduler.js';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

// Launch cadence: 2 videos per week per channel (a steady, reviewable rhythm rather than mass production).
const DEFAULT_SCHEDULES: VideoSchedule[] = [
  { channelId: 'rise-and-ruin', weekday: 2, time: '15:00', enabled: true },
  { channelId: 'rise-and-ruin', weekday: 5, time: '15:00', enabled: true },
  { channelId: 'failure-point', weekday: 1, time: '17:00', enabled: true },
  { channelId: 'failure-point', weekday: 4, time: '17:00', enabled: true },
  { channelId: 'human-odyssey', weekday: 3, time: '16:00', enabled: true },
  { channelId: 'human-odyssey', weekday: 6, time: '16:00', enabled: true }
];

export class SchedulerDatabase {
  private dbPath = './data/scheduler.json';
  private schedulesPath = './data/schedules.json';

  constructor() {
    this.ensureDatabase();
  }

  private async ensureDatabase() {
    try {
      await mkdir('./data', { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
    
    if (!existsSync(this.dbPath)) {
      await this.saveVideos([]);
    }
    
    if (!existsSync(this.schedulesPath)) {
      const defaultSchedules = DEFAULT_SCHEDULES;
      await this.saveSchedules(defaultSchedules);
    }
  }

  async getVideos(): Promise<ScheduledVideo[]> {
    const data = await readFile(this.dbPath, 'utf-8');
    const parsed = JSON.parse(data) as Array<{
      scheduledDate: string;
      createdAt: string;
      publishedAt?: string;
      [key: string]: unknown;
    }>;
    return parsed.map((v) => ({
      ...v,
      scheduledDate: new Date(v.scheduledDate),
      createdAt: new Date(v.createdAt),
      publishedAt: v.publishedAt ? new Date(v.publishedAt) : undefined
    })) as ScheduledVideo[];
  }

  async saveVideos(videos: ScheduledVideo[]): Promise<void> {
    await writeFile(this.dbPath, JSON.stringify(videos, null, 2));
  }

  async addVideo(video: ScheduledVideo): Promise<void> {
    const videos = await this.getVideos();
    videos.push(video);
    await this.saveVideos(videos);
  }

  async updateVideo(id: string, updates: Partial<ScheduledVideo>): Promise<void> {
    const videos = await this.getVideos();
    const index = videos.findIndex(v => v.id === id);
    if (index >= 0) {
      videos[index] = { ...videos[index], ...updates };
      await this.saveVideos(videos);
    }
  }

  async deleteVideo(id: string): Promise<void> {
    const videos = await this.getVideos();
    await this.saveVideos(videos.filter(v => v.id !== id));
  }

  async getVideosByStatus(status: ScheduledVideo['status']): Promise<ScheduledVideo[]> {
    const videos = await this.getVideos();
    return videos.filter(v => v.status === status);
  }

  async getVideosByDateRange(start: Date, end: Date): Promise<ScheduledVideo[]> {
    const videos = await this.getVideos();
    return videos.filter(v => 
      v.scheduledDate >= start && v.scheduledDate <= end
    );
  }

  async getSchedules(): Promise<VideoSchedule[]> {
    const data = await readFile(this.schedulesPath, 'utf-8');
    return JSON.parse(data);
  }

  async saveSchedules(schedules: VideoSchedule[]): Promise<void> {
    await writeFile(this.schedulesPath, JSON.stringify(schedules, null, 2));
  }

  async updateSchedule(channelId: string, weekday: number, updates: Partial<VideoSchedule>): Promise<void> {
    const schedules = await this.getSchedules();
    const index = schedules.findIndex(s => s.channelId === channelId && s.weekday === weekday);
    if (index >= 0) {
      schedules[index] = { ...schedules[index], ...updates };
      await this.saveSchedules(schedules);
    }
  }
}
