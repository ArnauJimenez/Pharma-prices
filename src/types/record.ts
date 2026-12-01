export interface AppRecord {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppRecordInput {
  title: string;
  content: string;
}
