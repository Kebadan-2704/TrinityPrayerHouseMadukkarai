export type MeetingPhoto = string | {
  src: string;
  objectPosition?: string;
};

export type MeetingSession = {
  label: string;
  ytId: string;
  description: string;
};

export type Meeting = {
  id: number;
  title: string;
  ytId?: string;
  description?: string;
  photos: MeetingPhoto[];
  sessions?: MeetingSession[];
  photoDisplay?: 'stack' | 'single-card';
};
