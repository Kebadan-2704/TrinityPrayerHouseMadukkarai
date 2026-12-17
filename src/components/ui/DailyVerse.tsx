'use client';

import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useLang, type Language } from '@/components/LangContext';
import styles from './DailyVerse.module.css';

interface VerseEntry {
  text: string;
  ref: string;
}

const wordOfHourLabel: Record<Language, string> = {
  en: 'Word of the Hour',
  ta: 'இந்த மணி நேர வார்த்தை',
  hi: 'इस घंटे का वचन',
};

const closeLabel: Record<Language, string> = {
  en: 'Close verse popup',
  ta: 'வசனத்தை மூடு',
  hi: 'वचन बंद करें',
};

const verses: Record<Language, VerseEntry[]> = {
  en: [
    { text: "For I know the plans I have for you, declares the LORD, plans for welfare and not for evil, to give you a future and a hope.", ref: "Jeremiah 29:11" },
    { text: "I can do all things through him who strengthens me.", ref: "Philippians 4:13" },
    { text: "Trust in the LORD with all your heart, and do not lean on your own understanding.", ref: "Proverbs 3:5" },
    { text: "Be strong and courageous. Do not be frightened, and do not be dismayed, for the LORD your God is with you wherever you go.", ref: "Joshua 1:9" },
    { text: "The LORD is my shepherd; I shall not want.", ref: "Psalm 23:1" },
    { text: "But they who wait for the LORD shall renew their strength; they shall mount up with wings like eagles.", ref: "Isaiah 40:31" },
    { text: "And we know that for those who love God all things work together for good, for those who are called according to his purpose.", ref: "Romans 8:28" },
    { text: "Come to me, all who labor and are heavy laden, and I will give you rest.", ref: "Matthew 11:28" },
    { text: "Cast all your anxiety on him because he cares for you.", ref: "1 Peter 5:7" },
    { text: "The LORD is my light and my salvation; whom shall I fear?", ref: "Psalm 27:1" },
    { text: "Do not be anxious about anything, but in everything by prayer and supplication with thanksgiving let your requests be made known to God.", ref: "Philippians 4:6" },
    { text: "For God gave us a spirit not of fear but of power and love and self-control.", ref: "2 Timothy 1:7" },
    { text: "The steadfast love of the LORD never ceases; his mercies never come to an end; they are new every morning.", ref: "Lamentations 3:22-23" },
    { text: "Fear not, for I am with you; be not dismayed, for I am your God; I will strengthen you, I will help you.", ref: "Isaiah 41:10" },
    { text: "Rejoice always, pray without ceasing, give thanks in all circumstances.", ref: "1 Thessalonians 5:16-18" },
    { text: "Your word is a lamp to my feet and a light to my path.", ref: "Psalm 119:105" },
    { text: "But the fruit of the Spirit is love, joy, peace, patience, kindness, goodness, faithfulness.", ref: "Galatians 5:22" },
    { text: "Commit your work to the LORD, and your plans will be established.", ref: "Proverbs 16:3" },
    { text: "Take delight in the LORD, and he will give you the desires of your heart.", ref: "Psalm 37:4" },
    { text: "Therefore, if anyone is in Christ, he is a new creation. The old has passed away; behold, the new has come.", ref: "2 Corinthians 5:17" },
    { text: "And my God will supply every need of yours according to his riches in glory in Christ Jesus.", ref: "Philippians 4:19" },
    { text: "Let all that you do be done in love.", ref: "1 Corinthians 16:14" },
    { text: "He heals the brokenhearted and binds up their wounds.", ref: "Psalm 147:3" },
    { text: "Peace I leave with you; my peace I give to you. Not as the world gives do I give to you.", ref: "John 14:27" },
  ],
  ta: [
    { text: "நீங்கள் எதிர்பார்த்திருக்கும் முடிவை உங்களுக்குக் கொடுக்கும்படிக்கு நான் உங்களிடத்திலே நினைத்திருக்கிற நினைவுகளை அறிவேன் என்று கர்த்தர் சொல்லுகிறார்; அவைகள் தீமைக்கல்ல, சமாதானத்துக்கேதுவான நினைவுகளே.", ref: "எரேமியா 29:11" },
    { text: "என்னைப் பெலப்படுத்துகிற கிறிஸ்துவினாலே எல்லாவற்றையும் செய்ய எனக்குப் பெலனுண்டு.", ref: "பிலிப்பியர் 4:13" },
    { text: "உன் சுயபுத்தியின்மேல் சாயாமல், உன் முழு இருதயத்தோடும் கர்த்தரில் நம்பிக்கையாயிரு.", ref: "நீதிமொழிகள் 3:5" },
    { text: "பலம் கொண்டு திடமனதாயிரு; திகையாதே, கலங்காதே; நீ போகும் இடமெல்லாம் உன் தேவனாகிய கர்த்தர் உன்னோடே இருக்கிறார்.", ref: "யோசுவா 1:9" },
    { text: "கர்த்தர் என் மேய்ப்பராயிருக்கிறார்; நான் தாழ்ச்சியடையேன்.", ref: "சங்கீதம் 23:1" },
    { text: "கர்த்தருக்குக் காத்திருக்கிறவர்களோ புதுப்பெலன் அடைந்து, கழுகுகளைப்போலச் செட்டைகளை அடித்து எழும்புவார்கள்.", ref: "ஏசாயா 40:31" },
    { text: "அன்றியும், அவருடைய தீர்மானத்தின்படி அழைக்கப்பட்டவர்களாய் தேவனிடத்தில் அன்புகூருகிறவர்களுக்குச் சகலமும் நன்மைக்கு ஏதுவாக நடக்கிறதென்று அறிந்திருக்கிறோம்.", ref: "ரோமர் 8:28" },
    { text: "வருத்தப்பட்டுப் பாரஞ்சுமக்கிறவர்களே! நீங்கள் எல்லாரும் என்னிடத்தில் வாருங்கள்; நான் உங்களுக்கு இளைப்பாறுதல் தருவேன்.", ref: "மத்தேயு 11:28" },
    { text: "அவர் உங்களை விசாரிக்கிறவரானபடியால், உங்கள் கவலைகளையெல்லாம் அவர்மேல் வைத்துவிடுங்கள்.", ref: "1 பேதுரு 5:7" },
    { text: "கர்த்தர் என் வெளிச்சமும் என் இரட்சிப்புமானவர்; யாருக்குப் பயப்படுவேன்?", ref: "சங்கீதம் 27:1" },
    { text: "நீங்கள் ஒன்றுக்கும் கவலைப்படாமல், எல்லாவற்றையுங்குறித்து உங்கள் விண்ணப்பங்களை ஸ்தோத்திரத்தோடே கூடிய ஜெபத்தினாலும் வேண்டுதலினாலும் தேவனுக்குத் தெரியப்படுத்துங்கள்.", ref: "பிலிப்பியர் 4:6" },
    { text: "தேவன் நமக்குப் பயமுள்ள ஆவியைக் கொடாமல், பலமும் அன்பும் தெளிந்த புத்தியுமுள்ள ஆவியையே கொடுத்திருக்கிறார்.", ref: "2 தீமோத்தேயு 1:7" },
    { text: "நாம் நிர்மூலமாகாதிருக்கிறது கர்த்தருடைய கிருபையே; அவருடைய இரக்கங்களுக்கு முடிவில்லை; அவைகள் காலைதோறும் புதியவைகள்.", ref: "புலம்பல் 3:22-23" },
    { text: "நீ பயப்படாதே, நான் உன்னுடனே இருக்கிறேன்; திகையாதே, நான் உன் தேவன்; நான் உன்னைப் பலப்படுத்தி உனக்குச் சகாயம்பண்ணுவேன்.", ref: "ஏசாயா 41:10" },
    { text: "எப்பொழுதும் சந்தோஷமாயிருங்கள். இடைவிடாமல் ஜெபம்பண்ணுங்கள். எல்லாவற்றிலேயும் ஸ்தோத்திரஞ்செய்யுங்கள்.", ref: "1 தெசலோனிக்கேயர் 5:16-18" },
    { text: "உம்முடைய வசனம் என் கால்களுக்குத் தீபமும், என் பாதைக்கு வெளிச்சமுமாயிருக்கிறது.", ref: "சங்கீதம் 119:105" },
    { text: "ஆவியின் கனியோ, அன்பு, சந்தோஷம், சமாதானம், நீடியபொறுமை, தயவு, நற்குணம், விசுவாசம்.", ref: "கலாத்தியர் 5:22" },
    { text: "உன் செய்கைகளைக் கர்த்தருக்கு ஒப்புவி; அப்பொழுது உன் யோசனைகள் உறுதிப்படும்.", ref: "நீதிமொழிகள் 16:3" },
    { text: "கர்த்தரிடத்தில் மனமகிழ்ச்சியாயிரு; அவர் உன் இருதயத்தின் வேண்டுதல்களை உனக்கு அருள்செய்வார்.", ref: "சங்கீதம் 37:4" },
    { text: "இப்படியிருக்க, ஒருவன் கிறிஸ்துவுக்குள்ளிருந்தால் புதுச்சிருஷ்டியாயிருக்கிறான்; பழையவைகள் ஒழிந்துபோயின, எல்லாம் புதிதாயின.", ref: "2 கொரிந்தியர் 5:17" },
    { text: "என் தேவன் தம்முடைய ஐசுவரியத்தின்படி உங்கள் குறைவையெல்லாம் கிறிஸ்து இயேசுவுக்குள் மகிமையிலே நிறைவாக்குவார்.", ref: "பிலிப்பியர் 4:19" },
    { text: "நீங்கள் செய்கிற யாவும் அன்போடே செய்யப்படக்கடவது.", ref: "1 கொரிந்தியர் 16:14" },
    { text: "இருதயம் நொறுங்குண்டவர்களைக் குணமாக்கி, அவர்களுடைய காயங்களைக் கட்டுகிறார்.", ref: "சங்கீதம் 147:3" },
    { text: "சமாதானத்தை உங்களுக்கு வைத்துப்போகிறேன், என்னுடைய சமாதானத்தையே உங்களுக்குக் கொடுக்கிறேன்; உலகம் கொடுக்கிறபிரகாரம் நான் உங்களுக்குக் கொடுக்கிறதில்லை.", ref: "யோவான் 14:27" },
  ],
  hi: [
    { text: "क्योंकि यहोवा की यह वाणी है, कि जो कल्पनाएँ मैं तुम्हारे विषय करता हूँ उन्हें मैं जानता हूँ; वे हानि की नहीं, वरन् कुशल ही की हैं, और अंत में तुम्हारी आशा पूरी करूँगा।", ref: "यिर्मयाह 29:11" },
    { text: "जो मुझे सामर्थ्य देता है, उसमें मैं सब कुछ कर सकता हूँ।", ref: "फिलिप्पियों 4:13" },
    { text: "तू अपनी समझ का सहारा न लेना, वरन् सम्पूर्ण मन से यहोवा पर भरोसा रखना।", ref: "नीतिवचन 3:5" },
    { text: "हियाव बाँध और दृढ़ हो जा; भय न खा, और तेरा मन कच्चा न हो; क्योंकि जहाँ-जहाँ तू जाएगा वहाँ-वहाँ तेरा परमेश्वर यहोवा तेरे संग रहेगा।", ref: "यहोशू 1:9" },
    { text: "यहोवा मेरा चरवाहा है, मुझे कुछ घटी न होगी।", ref: "भजन संहिता 23:1" },
    { text: "परन्तु जो यहोवा की बाट जोहते हैं, वे नया बल प्राप्त करते जाएँगे; वे उकाबों के समान पंख फैलाकर उड़ेंगे।", ref: "यशायाह 40:31" },
    { text: "और हम जानते हैं कि जो लोग परमेश्वर से प्रेम रखते हैं, उनके लिए सब बातें मिलकर भलाई ही को उत्पन्न करती हैं; अर्थात् उन्हीं के लिए जो उसकी इच्छा के अनुसार बुलाए हुए हैं।", ref: "रोमियों 8:28" },
    { text: "हे सब परिश्रम करनेवालों और बोझ से दबे लोगों, मेरे पास आओ; मैं तुम्हें विश्राम दूँगा।", ref: "मत्ती 11:28" },
    { text: "अपनी सारी चिन्ता उसी पर डाल दो, क्योंकि उसको तुम्हारा ध्यान है।", ref: "1 पतरस 5:7" },
    { text: "यहोवा मेरी ज्योति और मेरा उद्धार है; मैं किस से डरूँ?", ref: "भजन संहिता 27:1" },
    { text: "किसी भी बात की चिन्ता मत करो, परन्तु हर एक बात में तुम्हारे निवेदन, प्रार्थना और विनती के द्वारा धन्यवाद के साथ परमेश्वर के सम्मुख उपस्थित किए जाएँ।", ref: "फिलिप्पियों 4:6" },
    { text: "क्योंकि परमेश्वर ने हमें भय की नहीं, पर सामर्थ्य, और प्रेम, और संयम की आत्मा दी है।", ref: "2 तीमुथियुस 1:7" },
    { text: "हम मिट नहीं गए; यह यहोवा की महाकरुणा का फल है, क्योंकि उसकी दया अमर है। प्रति भोर वह नई होती रहती है।", ref: "विलापगीत 3:22-23" },
    { text: "मत डर, क्योंकि मैं तेरे संग हूँ; इधर-उधर मत ताक, क्योंकि मैं तेरा परमेश्वर हूँ; मैं तुझे दृढ़ करूँगा और तेरी सहायता करूँगा।", ref: "यशायाह 41:10" },
    { text: "सदा आनन्दित रहो। निरन्तर प्रार्थना में लगे रहो। हर बात में धन्यवाद करो।", ref: "1 थिस्सलुनीकियों 5:16-18" },
    { text: "तेरा वचन मेरे पाँव के लिए दीपक, और मेरे मार्ग के लिए उजियाला है।", ref: "भजन संहिता 119:105" },
    { text: "पर आत्मा का फल प्रेम, आनन्द, शान्ति, धीरज, कृपा, भलाई, विश्वास है।", ref: "गलातियों 5:22" },
    { text: "अपने कामों को यहोवा पर डाल दे, इससे तेरी कल्पनाएँ सिद्ध होंगी।", ref: "नीतिवचन 16:3" },
    { text: "यहोवा को अपने सुख का मूल जान, और वह तेरे मन के मनोरथों को पूरा करेगा।", ref: "भजन संहिता 37:4" },
    { text: "सो यदि कोई मसीह में है तो वह नई सृष्टि है: पुरानी बातें बीत गई हैं; देखो, वे सब नई हो गई हैं।", ref: "2 कुरिन्थियों 5:17" },
    { text: "मेरा परमेश्वर भी अपने उस धन के अनुसार जो महिमा सहित मसीह यीशु में है, तुम्हारी हर एक घटी को पूरा करेगा।", ref: "फिलिप्पियों 4:19" },
    { text: "जो कुछ तुम करते हो, वह सब प्रेम से करो।", ref: "1 कुरिन्थियों 16:14" },
    { text: "वह टूटे मनवालों को चंगा करता है, और उनके घावों पर पट्टी बाँधता है।", ref: "भजन संहिता 147:3" },
    { text: "मैं तुम्हें शान्ति दिए जाता हूँ, अपनी शान्ति तुम्हें देता हूँ; जैसे संसार देता है, मैं तुम्हें नहीं देता।", ref: "यूहन्ना 14:27" },
  ],
};

export default function DailyVerse() {
  const { lang } = useLang();
  const [isVisible, setIsVisible] = useState(false);
  const [verseIndex, setVerseIndex] = useState<number | null>(null);

  useEffect(() => {
    const hasSeenPopup = sessionStorage.getItem('tph-verse-seen');
    if (hasSeenPopup) return;

    const timer = setTimeout(() => {
      const currentHour = new Date().getHours();
      setVerseIndex(currentHour % verses.en.length);
      setIsVisible(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  const handleClose = () => {
    setIsVisible(false);
    sessionStorage.setItem('tph-verse-seen', 'true');
  };

  if (verseIndex === null) return null;
  const verse = (verses[lang] ?? verses.en)[verseIndex];

  return (
    <div className={`${styles.versePopup} ${isVisible ? styles.visible : ''}`}>
      <div className={styles.header}>
        <span className={styles.title}>{wordOfHourLabel[lang] ?? wordOfHourLabel.en}</span>
        <button onClick={handleClose} className={styles.closeBtn} aria-label={closeLabel[lang] ?? closeLabel.en}>
          <X size={18} />
        </button>
      </div>
      <p className={styles.verseText}>&ldquo;{verse.text}&rdquo;</p>
      <span className={styles.verseRef}>— {verse.ref}</span>
    </div>
  );
}
