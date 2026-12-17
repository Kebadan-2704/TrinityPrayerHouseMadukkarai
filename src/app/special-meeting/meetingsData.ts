export type { Meeting, MeetingPhoto, MeetingSession } from './meetingsData.types';
export { meetingsEn } from './meetingsData.en';

export const localTranslations = {
  en: {
    secLabel: 'Special Meetings',
    heroTitle: 'Special Meetings',
    subtitle: 'Join us for our special gatherings and divine encounters.',
  },
  ta: {
    secLabel: 'சிறப்பு கூட்டங்கள்',
    heroTitle: 'சிறப்பு கூட்டங்கள்',
    subtitle: 'எங்கள் சிறப்பு கூட்டங்கள் மற்றும் தெய்வீக சந்திப்புகளில் எங்களுடன் இணையுங்கள்.',
  },
  hi: {
    secLabel: 'विशेष बैठकें',
    heroTitle: 'विशेष बैठकें',
    subtitle: 'हमारी विशेष सभाओं और ईश्वरीय मुलाकातों में हमारे साथ शामिल हों।',
  },
} as const;
