export enum StylistState {
  IDLE = 'IDLE',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR'
}

export interface HairStats {
  rating: number; // 1-10
  vibe: string;
  critique: string;
}

export interface AudioVisualizerData {
  volume: number;
}

export interface LogMessage {
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp: number;
}
