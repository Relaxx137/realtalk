export interface TranscriptSegment {
  id: string;
  text: string;
  isFinal: boolean;
  timestamp: Date;
}

export interface AIAnswer {
  id: string;
  transcriptId: string;
  questionDetected: string;
  suggestion: string;
  timestamp: Date;
}
