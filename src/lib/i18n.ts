import type { LangCode } from './jarvisLogic';

type TranslationTuple = [string, string, string, string];

const ROWS: TranslationTuple[] = [
  ['खरीदें', 'Buy', 'ಖರೀದಿಸಿ', 'కొనండి'],
  ['भारत का सबसे एडवांस्ड AI असिस्टेंट', 'India’s Most Advanced AI Assistant', 'ಭಾರತದ ಅತ್ಯಾಧುನಿಕ AI ಅಸಿಸ್ಟೆಂಟ್', 'భారతదేశపు అత్యంత అధునాతన AI అసిస్టెంట్'],
  [
    'Smarter · Faster · More Powerful। बोलिए, और Jarvis आपका फ़ोन चलाए: वीडियो एडिटिंग, लाइव कैमरा, लोकेशन और बहुत कुछ।',
    'Smarter · Faster · More Powerful. Just speak and Jarvis runs your phone: video editing, live camera, location and much more.',
    'Smarter · Faster · More Powerful. ಮಾತನಾಡಿ, Jarvis ನಿಮ್ಮ ಫೋನ್ ನಡೆಸುತ್ತದೆ: ವಿಡಿಯೋ ಎಡಿಟಿಂಗ್, ಲೈವ್ ಕ್ಯಾಮೆರಾ, ಲೊಕೇಶನ್ ಮತ್ತು ಇನ್ನಷ್ಟು.',
    'Smarter · Faster · More Powerful. మాట్లాడండి, Jarvis మీ ఫోన్‌ను నడిపిస్తుంది: వీడియో ఎడిటింగ్, లైవ్ కెమెరా, లొకేషన్ మరియు ఇంకా ఎన్నో.',
  ],
  ['अभी Jarvis पाएँ →', 'Get Jarvis Now →', 'ಈಗಲೇ Jarvis ಪಡೆಯಿರಿ →', 'ఇప్పుడే Jarvis పొందండి →'],
  ['▶ डेमो देखें', '▶ Watch Demo', '▶ ಡೆಮೊ ನೋಡಿ', '▶ డెమో చూడండి'],
  ['⚡ वेरिफ़ाई होते ही कोड', '⚡ Activation code right after verification', '⚡ ಪರಿಶೀಲನೆಯಾದ ತಕ್ಷಣ ಕೋಡ್', '⚡ ధృవీకరణ కాగానే కోడ్'],
  ['🔒 UPI से सुरक्षित पेमेंट', '🔒 Secure UPI payment', '🔒 UPI ಸುರಕ್ಷಿತ ಪಾವತಿ', '🔒 UPI సురక్షిత చెల్లింపు'],
  ['🔑 1 यूनीक ID कोड', '🔑 1 unique ID activation code', '🔑 1 ಯೂನಿಕ್ ID ಕೋಡ್', '🔑 1 యూనిక్ ID కోడ్'],
  ['Jarvis क्या-क्या कर सकता है', 'What Jarvis can do', 'Jarvis ಏನೆಲ್ಲಾ ಮಾಡಬಲ್ಲದು', 'Jarvis ఏమేం చేయగలదు'],
  ['एक ऐप, बहुत सारे स्मार्ट मोड', 'One app, many smart modes', 'ಒಂದು ಆ್ಯಪ್, ಹಲವು ಸ್ಮಾರ್ಟ್ ಮೋಡ್‌ಗಳು', 'ఒక యాప్, ఎన్నో స్మార్ట్ మోడ్‌లు'],
  ['बोलकर वीडियो एडिट करें', 'Edit videos by voice', 'ಮಾತಿನಿಂದ ವಿಡಿಯೋ ಎಡಿಟ್ ಮಾಡಿ', 'మాటతో వీడియో ఎడిట్ చేయండి'],
  ['कैमरे में जो दिखे, उसे समझे', 'Understands what the camera sees', 'ಕ್ಯಾಮೆರಾದಲ್ಲಿ ಕಾಣುವುದನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತದೆ', 'కెమెరాలో కనిపించేది అర్థం చేసుకుంటుంది'],
  ['लोकेशन के हिसाब से मदद', 'Help based on your location', 'ನಿಮ್ಮ ಲೊಕೇಶನ್ ಆಧಾರಿತ ಸಹಾಯ', 'మీ లొకేషన్ ఆధారంగా సహాయం'],
  ['वीडियो देखकर जवाब दे', 'Watches videos and answers', 'ವಿಡಿಯೋ ನೋಡಿ ಉತ್ತರಿಸುತ್ತದೆ', 'వీడియో చూసి సమాధానం ఇస్తుంది'],
  ['फ़ोन का पूरा कंट्रोल', 'Full control of your phone', 'ಫೋನ್‌ನ ಸಂಪೂರ್ಣ ನಿಯಂತ್ರಣ', 'ఫోన్‌పై పూర్తి నియంత్రణ'],
  ['बोलकर राइड बुक करें', 'Book rides by voice', 'ಮಾತಿನಿಂದ ರೈಡ್ ಬುಕ್ ಮಾಡಿ', 'మాటతో రైడ్ బుక్ చేయండి'],
  ['हिंदी और English में बात करें', 'Talk in Hindi and English', 'ಹಿಂದಿ ಮತ್ತು English ನಲ್ಲಿ ಮಾತನಾಡಿ', 'హిందీ మరియు English లో మాట్లాడండి'],
  ['तेज़ और सटीक जवाब', 'Fast and accurate answers', 'ವೇಗದ ಮತ್ತು ನಿಖರ ಉತ್ತರಗಳು', 'వేగవంతమైన, ఖచ్చితమైన సమాధానాలు'],
  ['कैसे मिलेगा?', 'How to get it', 'ಹೇಗೆ ಪಡೆಯುವುದು?', 'ఎలా పొందాలి?'],
  ['सिर्फ़ 3 आसान स्टेप', 'Just 3 easy steps', 'ಕೇವಲ 3 ಸುಲಭ ಹಂತಗಳು', 'కేవలం 3 సులభమైన స్టెప్స్'],
  ['प्लान चुनें', 'Choose a plan', 'ಪ್ಲಾನ್ ಆಯ್ಕೆಮಾಡಿ', 'ప్లాన్ ఎంచుకోండి'],
  ['अपने हिसाब का प्लान सेलेक्ट करें', 'Pick the plan that suits you', 'ನಿಮಗೆ ಸರಿಹೊಂದುವ ಪ್ಲಾನ್ ಆರಿಸಿ', 'మీకు సరిపోయే ప్లాన్ ఎంచుకోండి'],
  ['पेमेंट करें', 'Pay', 'ಪಾವತಿಸಿ', 'చెల్లించండి'],
  ['QR स्कैन करें या UPI ऐप से', 'Scan the QR or use your UPI app', 'QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಅಥವಾ UPI ಆ್ಯಪ್ ಬಳಸಿ', 'QR స్కాన్ చేయండి లేదా UPI యాప్ వాడండి'],
  ['एक्टिवेशन कोड पाएँ', 'Get your code', 'ಆಕ್ಟಿವೇಶನ್ ಕೋಡ್ ಪಡೆಯಿರಿ', 'యాక్టివేషన్ కోడ్ పొందండి'],
  ['वेरिफ़ाई होते ही 1 नया कोड इसी स्क्रीन पर', '1 fresh code appears live right on this screen', 'ಪರಿಶೀಲನೆಯಾದ ತಕ್ಷಣ 1 ಹೊಸ ಕೋಡ್ ಇದೇ ಪರದೆಯಲ್ಲಿ', 'ధృవీకరణ కాగానే 1 కొత్త కోడ్ ఇదే స్క్రీన్‌పై'],
  ['अपना प्लान चुनें', 'Choose your plan', 'ನಿಮ್ಮ ಪ್ಲಾನ್ ಆರಿಸಿ', 'మీ ప్లాన్ ఎంచుకోండి'],
  ['कोई छुपा चार्ज नहीं', 'No hidden charges', 'ಯಾವುದೇ ಗುಪ್ತ ಶುಲ್ಕವಿಲ್ಲ', 'దాచిన ఛార్జీలు లేవు'],
  ['पेमेंट', 'Payment', 'ಪಾವತಿ', 'చెల్లింపు'],
  ['चुना गया प्लान', 'Selected plan', 'ಆಯ್ಕೆ ಮಾಡಿದ ಪ್ಲಾನ್', 'ఎంచుకున్న ప్లాన్'],
  ['पेमेंट सबमिट करें', 'Submit & get code', 'ಪಾವತಿ ಸಲ್ಲಿಸಿ', 'చెల్లింపు సమర్పించండి'],
  ['✅ पेमेंट वेरिफ़ाई हो गया! धन्यवाद', '✅ Payment verified! Thank you', '✅ ಪಾವತಿ ಪರಿಶೀಲನೆಯಾಯಿತು! ಧನ್ಯವಾದ', '✅ చెల్లింపు ధృవీకరించబడింది! ధన్యవాదాలు'],
  ['आपका पर्सनल एक्टिवेशन कोड (सिर्फ़ 1 नया कोड, किसी को शेयर न करें):', 'Your personal activation code (1 unique code only — do not share):', 'ನಿಮ್ಮ ವೈಯಕ್ತಿಕ ಆಕ್ಟಿವೇಶನ್ ಕೋಡ್ (1 ಹೊಸ ಕೋಡ್ ಮಾತ್ರ, ಯಾರಿಗೂ ಹಂಚಬೇಡಿ):', 'మీ వ్యక్తిగత యాక్టివేషన్ కోడ్ (1 కొత్త కోడ్ మాత్రమే, ఎవరితోనూ పంచుకోకండి):'],
  ['कोड कॉपी करें', 'Copy code', 'ಕೋಡ್ ನಕಲಿಸಿ', 'కోడ్ కాపీ చేయండి'],
  ['कॉपी हो गया ✓', 'Copied ✓', 'ನಕಲಾಯಿತು ✓', 'కాపీ అయింది ✓'],
  ['इस कोड स्क्रीन का स्क्रीनशॉट ज़रूर सेव कर लें।', 'Please take and save a screenshot of this code screen.', 'ಈ ಕೋಡ್ ಪರದೆಯ ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅನ್ನು ಖಂಡಿತವಾಗಿ ಉಳಿಸಿಕೊಳ್ಳಿ.', 'ఈ కోడ్ స్క్రీన్ స్క్రీన్‌షాట్ తప్పకుండా సేవ్ చేసుకోండి.'],
  ['इस कोड को डालते ही आपकी ID तुरंत एक्टिव हो जाएगी। यह कोड सिर्फ़ आपके लिए है और एक बार इस्तेमाल होता है।', 'Enter this code to activate your ID immediately. This single code is exclusively yours and can only be used once.', 'ಈ ಕೋಡ್ ನಮೂದಿಸಿದ ತಕ್ಷಣ ನಿಮ್ಮ ID ಆಕ್ಟಿವ್ ಆಗುತ್ತದೆ. ಈ ಕೋಡ್ ನಿಮಗಾಗಿ ಮಾತ್ರ ಮತ್ತು ಒಮ್ಮೆ ಮಾತ್ರ ಬಳಸಬಹುದು.', 'ఈ కోడ్ నమోదు చేయగానే మీ ID వెంటనే యాక్టివేట్ అవుతుంది. ఈ కోడ్ మీ కోసం మాత్రమే మరియు ఒక్కసారే వాడవచ్చు.'],
  ['ऑर्डर आईडी', 'Order ID', 'ಆರ್ಡರ್ ಐಡಿ', 'ఆర్డర్ ఐడీ'],
  ['वेरिफ़ाइड प्लान', 'Verified plan', 'ಪರಿಶೀಲಿಸಿದ ಪ್ಲಾನ್', 'ధృవీకరించిన ప్లాన్'],
  ['सिंगल यूज़ कोड', 'Single-use code', 'ಸಿಂಗಲ್-ಯೂಸ್ ಕೋಡ್', 'సింగిల్-యూజ్ కోడ్'],
  ['डेमो वीडियो', 'Demo video', 'ಡೆಮೊ ವಿಡಿಯೋ', 'డెమో వీడియో'],
  ['अक्सर पूछे जाने वाले सवाल', 'Frequently asked questions', 'ಪದೇ ಪದೇ ಕೇಳುವ ಪ್ರಶ್ನೆಗಳು', 'తరచుగా అడిగే ప్రశ్నలు'],
  ['पेमेंट के बाद कोड कब मिलेगा?', 'When do I get the code after payment?', 'ಪಾವತಿಯ ನಂತರ ಕೋಡ್ ಯಾವಾಗ ಸಿಗುತ್ತದೆ?', 'చెల్లింపు తర్వాత కోడ్ ఎప్పుడు వస్తుంది?'],
  ['पेमेंट करके 12 अंकों का UTR डालें। वेरिफ़ाई होते ही तुरंत इसी स्क्रीन पर आपका 1 नया एक्टिवेशन कोड और कॉपी बटन दिख जाएगा।', 'Pay and enter your 12-digit UTR number. As soon as it is verified, your 1 fresh activation code and copy button appear live on this screen.', 'ಪಾವತಿಸಿ 12 ಅಂಕೆಗಳ UTR ಸಂಖ್ಯೆ ನಮೂದಿಸಿ. ಪರಿಶೀಲನೆಯಾದ ತಕ್ಷಣ ಇದೇ ಪರದೆಯಲ್ಲಿ ನಿಮ್ಮ 1 ಹೊಸ ಆಕ್ಟಿವೇಶನ್ ಕೋಡ್ ಮತ್ತು ಕಾಪಿ ಬಟನ್ ಕಾಣಿಸುತ್ತದೆ.', 'చెల్లించి 12 అంకెల UTR నంబర్ నమోదు చేయండి. ధృవీకరణ కాగానే ఇదే స్క్రీన్‌పై మీ 1 కొత్త యాక్టివేషన్ కోడ్ మరియు కాపీ బటన్ కనిపిస్తాయి.'],
  ['कोड से ID कैसे एक्टिवेट करें?', 'How do I activate my ID with the code?', 'ಕೋಡ್‌ನಿಂದ ID ಹೇಗೆ ಆಕ್ಟಿವೇಟ್ ಮಾಡುವುದು?', 'కోడ్‌తో ID ఎలా యాక్టివేట్ చేయాలి?'],
  ['कॉपी बटन से अपना कोड कॉपी करें, फिर ऐप में जाकर जैसा है वैसा ही पेस्ट करें (बड़े अक्षर, बिना स्पेस)। आपकी ID तुरंत एक्टिव हो जाएगी।', 'Tap Copy to copy your code, then paste it into the app exactly as shown (uppercase, no spaces). Your ID activates immediately.', 'ಕಾಪಿ ಬಟನ್ ಒತ್ತಿ ಕೋಡ್ ನಕಲಿಸಿ, ನಂತರ ಆ್ಯಪ್‌ನಲ್ಲಿ ಅದೇ ರೀತಿ ಪೇಸ್ಟ್ ಮಾಡಿ (ದೊಡ್ಡ ಅಕ್ಷರ, ಸ್ಪೇಸ್ ಇಲ್ಲದೆ). ನಿಮ್ಮ ID ತಕ್ಷಣ ಆಕ್ಟಿವ್ ಆಗುತ್ತದೆ.', 'కాపీ బటన్ నొక్కి కోడ్ కాపీ చేసి, యాప్‌లో ఉన్నట్లే పేస్ట్ చేయండి (పెద్ద అక్షరాలు, స్పేస్ లేకుండా). మీ ID వెంటనే యాక్టివేట్ అవుతుంది.'],
  ['क्या मुझे सिर्फ़ एक कोड मिलेगा?', 'Will I receive only one code?', 'ನನಗೆ ಕೇವಲ ಒಂದು ಕೋಡ್ ಸಿಗುತ್ತದೆಯೇ?', 'నాకు ఒకే ఒక్క కోడ్ వస్తుందా?'],
  ['हाँ, सुरक्षा के लिए हर वेरिफ़ाइड पेमेंट पर सिर्फ़ 1 यूनीक और नया एक्टिवेशन कोड दिया जाता है। पूरा कोड कभी शेयर नहीं किया जाता।', 'Yes. For security, each verified payment unlocks strictly 1 fresh, unique activation code—never the full code list.', 'ಹೌದು, ಭದ್ರತೆಗಾಗಿ ಪ್ರತಿ ಪರಿಶೀಲಿಸಿದ ಪಾವತಿಗೆ ಕೇವಲ 1 ಹೊಸ ಯೂನಿಕ್ ಕೋಡ್ ಮಾತ್ರ ನೀಡಲಾಗುತ್ತದೆ.', 'అవును, భద్రత కోసం ప్రతి ధృవీకరించిన చెల్లింపుకు కేవలం 1 కొత్త యూనిక్ కోడ్ మాత్రమే ఇవ్వబడుతుంది.'],
  ['कोड काम नहीं कर रहा या पैसे कट गए?', 'Code not working or money deducted?', 'ಕೋಡ್ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲವೇ ಅಥವಾ ಹಣ ಕಟ್ ಆಯಿತೇ?', 'కోడ్ పని చేయడం లేదా లేదా డబ్బులు కట్ అయ్యాయా?'],
  ['घबराएँ नहीं। स्क्रीनशॉट या UTR नंबर के साथ नीचे WhatsApp पर भेजें, हम तुरंत मदद करेंगे।', 'Do not worry. Send your screenshot or UTR number on WhatsApp below and we will help immediately.', 'ಆತಂಕ ಬೇಡ. ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ UTR ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಕೆಳಗಿನ WhatsApp ಗೆ ಕಳುಹಿಸಿ, ತಕ್ಷಣ ಸಹಾಯ ಮಾಡುತ್ತೇವೆ.', 'కంగారు పడకండి. స్క್ರೀన్‌షాಟ್ లేదా UTR నంబర్‌తో కింది WhatsApp కు పంపండి, వెంటనే సహాయం చేస్తాం.'],
  ['मदद चाहिए?', 'Need help?', 'ಸಹಾಯ ಬೇಕೇ?', 'సహాయం కావాలా?'],
  ['हमारा AI असिस्टेंट 24x7 जवाब देता है, या सीधे WhatsApp करें', 'Our AI assistant answers 24x7, or WhatsApp us directly', 'ನಮ್ಮ AI ಅಸಿಸ್ಟೆಂಟ್ 24x7 ಉತ್ತರಿಸುತ್ತದೆ, ಅಥವಾ ನೇರವಾಗಿ WhatsApp ಮಾಡಿ', 'మా AI అసిస్టెంట్ 24x7 సమాధానం ఇస్తుంది, లేదా నేరుగా WhatsApp చేయండి'],
  ['💬 AI चैट खोलें', '💬 Open AI Chat', '💬 AI ಚಾಟ್ ತೆರೆಯಿರಿ', '💬 AI చాట్ తెరవండి'],
  ['WhatsApp पर बात करें', 'Chat on WhatsApp', 'WhatsApp ನಲ್ಲಿ ಮಾತನಾಡಿ', 'WhatsApp లో మాట్లాడండి'],
  ['बात नहीं बनी? WhatsApp पर आइए →', 'Still stuck? Talk to us on WhatsApp →', 'ಸಮಸ್ಯೆ ಬಗೆಹರಿಯಲಿಲ್ಲವೇ? WhatsApp ಗೆ ಬನ್ನಿ →', 'పరిష్కారం కాలేదా? WhatsApp కి రండి →'],
  ['1 महीना', '1 Month', '1 ತಿಂಗಳು', '1 నెల'],
  ['3 महीने', '3 Months', '3 ತಿಂಗಳುಗಳು', '3 నెలలు'],
  ['परमानेंट', 'Permanent', 'ಶಾಶ್ವತ', 'శాశ్వతం'],
  ['/महीना', '/month', '/ತಿಂಗಳು', '/నెల'],
  ['/तिमाही', '/quarter', '/ತ್ರೈಮಾಸಿಕ', '/త్రైమాసికం'],
  ['/एक बार', '/one time', '/ಒಮ್ಮೆ', '/ఒకసారి'],
  ['सभी फ़ीचर्स', 'All features', 'ಎಲ್ಲಾ ವೈಶಿಷ್ಟ್ಯಗಳು', 'అన్ని ఫీచర్లు'],
  ['1 महीने की वैलिडिटी', '1 month validity', '1 ತಿಂಗಳ ವ್ಯಾಲಿಡಿಟಿ', '1 నెల వ్యాలిడిటీ'],
  ['3 महीने की वैलिडिटी', '3 months validity', '3 ತಿಂಗಳ ವ್ಯಾಲಿಡಿಟಿ', '3 నెలల వ్యాలిడిటీ'],
  ['एक बार पेमेंट, हमेशा के लिए', 'Pay once, use forever', 'ಒಮ್ಮೆ ಪಾವತಿಸಿ, ಶಾಶ್ವತವಾಗಿ ಬಳಸಿ', 'ఒకసారి చెల్లించండి, ఎప్పటికీ వాడండి'],
  ['स्टॉक ख़त्म', 'Out of stock', 'ಸ್ಟಾಕ್ ಮುಗಿದಿದೆ', 'స్టాక్ అయిపోయింది'],
  ['अभी {n} का प्लान उपलब्ध नहीं है, स्टॉक ख़त्म हो चुका है। जल्द ही दोबारा उपलब्ध होगा।', 'The {n} plan is not available right now. It is out of stock and will be back soon.', 'ಈಗ {n} ಪ್ಲಾನ್ ಲಭ್ಯವಿಲ್ಲ, ಸ್ಟಾಕ್ ಮುಗಿದಿದೆ. ಶೀಘ್ರದಲ್ಲೇ ಮತ್ತೆ ಲಭ್ಯವಾಗುತ್ತದೆ.', 'ప్రస్తుతం {n} ప్లాన్ అందుబాటులో లేదు, స్టాక్ అయిపోయింది. త్వరలో మళ్లీ అందుబాటులోకి వస్తుంది.'],
  ['कुछ गड़बड़ हुई, दोबारा कोशिश करें।', 'Something went wrong. Please try again.', 'ಏನೋ ತಪ್ಪಾಯಿತು, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', 'ఏదో తప్పు జరిగింది, మళ్లీ ప్రయత్నించండి.'],
  ['नमस्ते! मैं Jarvis Support हूँ 👋 प्लान, पेमेंट या एक्टिवेशन कोड, किसी भी बारे में पूछिए।', 'Hello! I am Jarvis Support 👋 Ask me anything about plans, payment, or activation codes.', 'ನಮಸ್ಕಾರ! ನಾನು Jarvis Support 👋 ಪ್ಲಾನ್, ಪಾವತಿ ಅಥವಾ ಆಕ್ಟಿವೇಶನ್ ಕೋಡ್ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.', 'నమస్కారం! నేను Jarvis Support 👋 ప్లాన్లు, చెల్లింపు లేదా యాక్టివేషన్ కోడ్ గురించి ఏదైనా అడగండి.'],
  ['अपना सवाल लिखें…', 'Type your question…', 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ…', 'మీ ప్రశ్న రాయండి…'],
  ['भेजें', 'Send', 'ಕಳುಹಿಸಿ', 'పంపండి'],
  ['लिख रहा हूँ…', 'Typing…', 'ಬರೆಯುತ್ತಿದ್ದೇನೆ…', 'రాస్తున్నాను…'],
  ['प्लान और कीमत', 'Plans and price', 'ಪ್ಲಾನ್ ಮತ್ತು ಬೆಲೆ', 'ప్లాన్లు మరియు ధర'],
  ['पेमेंट की दिक्कत', 'Payment problem', 'ಪಾವತಿ ಸಮಸ್ಯೆ', 'చెల్లింపు సమస్య'],
  ['कोड कब मिलेगा?', 'When do I get the code?', 'ಕೋಡ್ ಯಾವಾಗ ಸಿಗುತ್ತದೆ?', 'కోడ్ ఎప్పుడు వస్తుంది?'],
  ['ID कैसे एक्टिवेट करें', 'How to activate my ID', 'ID ಹೇಗೆ ಆಕ್ಟಿವೇಟ್ ಮಾಡುವುದು', 'ID ఎలా యాక్టివేట్ చేయాలి'],
  ['मेरे लिए कौन सा प्लान?', 'Which plan is for me?', 'ನನಗೆ ಯಾವ ಪ್ಲಾನ್?', 'నాకు ఏ ప్లాన్?'],
  ['सुन रहा हूँ…', 'Listening…', 'ಕೇಳುತ್ತಿದ್ದೇನೆ…', 'వింటున్నాను…'],
  ['UPI ऐप खोलें', 'Open UPI app', 'UPI ಆ್ಯಪ್ ತೆರೆಯಿರಿ', 'UPI యాప్ తెరవండి'],
  ['1. QR से पेमेंट करें', '1. Pay using the QR', '1. QR ಮೂಲಕ ಪಾವತಿಸಿ', '1. QR తో చెల్లించండి'],
  ['ऊपर दिखी रकम ही भेजें।', 'Send exactly the amount shown above.', 'ಮೇಲೆ ತೋರಿಸಿದ ಮೊತ್ತವನ್ನೇ ಕಳುಹಿಸಿ.', 'పైన చూపిన మొత్తమే పంపండి.'],
  ['2. पेमेंट कन्फ़र्म करके कोड पाएँ', '2. Confirm payment to get your code', '2. ಪಾವತಿ ದೃಢೀಕರಿಸಿ ಕೋಡ್ ಪಡೆಯಿರಿ', '2. చెల్లింపు నిర్ధారించి కోడ్ పొందండి'],
  ['अपने UPI ऐप की पेमेंट डिटेल से 12 अंकों का UTR / Ref No डालें — वेरिफ़ाई होते ही तुरंत 1 नया कोड इसी स्क्रीन पर दिखेगा।', 'Enter the 12-digit UTR / Ref No from your UPI app details — your 1 fresh code appears live here once verified.', 'ನಿಮ್ಮ UPI ಆ್ಯಪ್‌ನಿಂದ 12 ಅಂಕೆಗಳ UTR / Ref No ನಮೂದಿಸಿ — ಪರಿಶೀಲನೆಯಾದ ತಕ್ಷಣ 1 ಹೊಸ ಕೋಡ್ ಇಲ್ಲೇ ಕಾಣಿಸುತ್ತದೆ.', 'మీ UPI యాప్ వివరాల నుండి 12 అంకెల UTR / Ref No నమోదు చేయండి — ధృవీకరణ కాగానే 1 కొత్త కోడ్ ఇక్కడే కనిపిస్తుంది.'],
  ['12 अंकों का UTR नंबर', '12-digit UTR number', '12 ಅಂಕೆಗಳ UTR ಸಂಖ್ಯೆ', '12 అంకెల UTR నంబర్'],
  ['WhatsApp नंबर (ऑप्शनल)', 'WhatsApp number (optional)', 'WhatsApp ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)', 'WhatsApp నంబర్ (ఐచ్ఛికం)'],
  ['UTR नहीं मिल रहा? सीधा WhatsApp पर स्क्रीनशॉट भेजें', 'Can’t find UTR? Send screenshot on WhatsApp', 'UTR ಸಿಗುತ್ತಿಲ್ಲವೇ? WhatsApp ನಲ್ಲಿ ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಕಳುಹಿಸಿ', 'UTR దొరకలేదా? WhatsApp లో స్క్రీన్‌షాట్ పంపండి'],
  ['⏳ पेमेंट वेरिफ़ाई हो रहा है…', '⏳ Verifying your payment…', '⏳ ನಿಮ್ಮ ಪಾವತಿ ಪರಿಶೀಲನೆಯಾಗುತ್ತಿದೆ…', '⏳ మీ చెల్లింపు ధృవీకరిస్తున్నాం…'],
  ['इस पेज को खुला रखें — पेमेंट कन्फ़र्म होते ही आपका 1 नया एक्टिवेशन कोड यहीं तुरंत दिख जाएगा।', 'Keep this page open — the moment payment is confirmed, your 1 fresh activation code will appear here automatically.', 'ಈ ಪುಟವನ್ನು ತೆರೆದಿಡಿ — ಪಾವತಿ ದೃಢೀಕರಣವಾದ ತಕ್ಷಣ ನಿಮ್ಮ 1 ಹೊಸ ಕೋಡ್ ಇಲ್ಲೇ ಕಾಣಿಸುತ್ತದೆ.', 'ఈ పేజీని తెరిచి ఉంచండి — చెల్లింపు నిర్ధారణ కాగానే మీ 1 కొత్త కోడ్ ఇక్కడే కనిపిస్తుంది.'],
  ['स्क्रीनशॉट WhatsApp पर भेजें (जल्दी अप्रूवल)', 'Send screenshot on WhatsApp (faster approval)', 'WhatsApp ನಲ್ಲಿ ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಕಳುಹಿಸಿ (ವೇಗದ ಅನುಮೋದನೆ)', 'WhatsApp లో స్క్రీన్‌షాట్ పంపండి (త్వరిత ఆమోదం)'],
  ['कृपया सही 12 अंकों का UTR नंबर डालें।', 'Please enter a valid 12-digit UTR number.', 'ದಯವಿಟ್ಟು ಸರಿಯಾದ 12 ಅಂಕೆಗಳ UTR ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.', 'దయచేసి సరైన 12 అంకెల UTR నంబర్ నమోదు చేయండి.'],
  ['यह UTR पहले ही इस्तेमाल हो चुका है। सही UTR डालें या WhatsApp करें।', 'This UTR has already been used or could not be submitted. Please check your UTR or contact us on WhatsApp.', 'ಈ UTR ಈಗಾಗಲೇ ಬಳಕೆಯಾಗಿದೆ. ಸರಿಯಾದ UTR ನಮೂದಿಸಿ ಅಥವಾ WhatsApp ಮಾಡಿ.', 'ఈ UTR ఇప్పటికే వాడబడింది. సరైన UTR నమోదు చేయండి లేదా WhatsApp చేయండి.'],
  ['पेमेंट नहीं मिल पाया या UTR सही नहीं है। कृपया WhatsApp पर स्क्रीनशॉट भेजें।', 'We could not find the payment or the UTR is incorrect. Please send a screenshot on WhatsApp.', 'ಪಾವತಿ ಸಿಗಲಿಲ್ಲ ಅಥವಾ UTR ತಪ್ಪಾಗಿದೆ. ದಯವಿಟ್ಟು WhatsApp ನಲ್ಲಿ ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಕಳುಹಿಸಿ.', 'చెల్లింపు కనబడలేదు లేదా UTR తప్పు. దయచేసి WhatsApp లో స్క్రీన్‌షాట్ పంపండి.'],
  ['कृपया सही 10 अंकों का WhatsApp नंबर डालें या खाली छोड़ें।', 'Please enter a valid 10-digit WhatsApp number or leave it blank.', 'ದಯವಿಟ್ಟು ಸರಿಯಾದ 10 ಅಂಕೆಗಳ WhatsApp ಸಂಖ್ಯೆ ನಮೂದಿಸಿ ಅಥವಾ ಖಾಲಿ ಬಿಡಿ.', 'దయచేసి సరైన 10 అంకెల WhatsApp నంబర్ నమోదు చేయండి లేదా ఖాళీగా ఉంచండి.'],
  ['नया ऑर्डर करें', 'Place another order', 'ಹೊಸ ಆರ್ಡರ್ ಮಾಡಿ', 'మరో ఆర్డర్ చేయండి'],
  ['सुरक्षित चेकआउट: हर पेमेंट पर सिर्फ़ 1 नया यूनीक कोड जारी होता है।', 'Safe checkout: strictly 1 unique activation code is issued per verified payment.', 'ಸುರಕ್ಷಿತ ಚೆಕ್‌ಔಟ್: ಪ್ರತಿ ಪರಿಶೀಲಿಸಿದ ಪಾವತಿಗೆ ಕೇವಲ 1 ಹೊಸ ಕೋಡ್ ಮಾತ್ರ.', 'సురక్షిత చెక్‌అవుట్: ప్రతి ధృవీకరించిన చెల్లింపుకు కేవలం 1 కొత్త కోడ్ మాత్రమే.'],
  ['ऑटो-वेरिफ़ाई पेमेंट (बिना UTR नंबर)', 'Auto-verified payment (no UTR needed)', 'ಆಟೋ-ವೆರಿಫೈ ಪಾವತಿ (UTR ಅಗತ್ಯವಿಲ್ಲ)', 'ఆటో-వెరిఫై చెల్లింపు (UTR అవసరం లేదు)'],
  ['GPay, PhonePe, Paytm या QR से पे करें — पेमेंट होते ही बैंक से अपने आप वेरिफ़ाई हो जाएगा।', 'Pay via GPay, PhonePe, Paytm or QR — payment is verified automatically with the bank.', 'GPay, PhonePe, Paytm ಅಥವಾ QR ಮೂಲಕ ಪಾವತಿಸಿ — ಪಾವತಿ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪರಿಶೀಲನೆಯಾಗುತ್ತದೆ.', 'GPay, PhonePe, Paytm లేదా QR తో చెల్లించండి — చెల్లింపు ఆటోమేటిక్‌గా ధృవీకరించబడుతుంది.'],
  ['अभी पे करें (ऑटो-वेरिफ़ाई)', 'Pay now (auto-verify)', 'ಈಗಲೇ ಪಾವತಿಸಿ (ಆಟೋ-ವೆರಿಫೈ)', 'ఇప్పుడే చెల్లించండి (ఆటో-వెరిఫై)'],
  ['पेमेंट गेटवे खुल रहा है…', 'Opening secure payment…', 'ಸುರಕ್ಷಿತ ಪಾವತಿ ತೆರೆಯುತ್ತಿದೆ…', 'సురక్షిత చెల్లింపు తెరుస్తోంది…'],
  ['बैंक से वेरिफ़ाई हो रहा है…', 'Verifying with bank…', 'ಬ್ಯಾಂಕ್‌ನೊಂದಿಗೆ ಪರಿಶೀಲಿಸುತ್ತಿದೆ…', 'బ్యాంక్‌తో ధృవీకరిస్తోంది…'],
  ['✅ पेमेंट बैंक से पक्का कन्फ़र्म हो गया!', '✅ Payment confirmed with the bank!', '✅ ಪಾವತಿ ಬ್ಯಾಂಕ್‌ನಿಂದ ದೃಢಪಟ್ಟಿದೆ!', '✅ చెల్లింపు బ్యాంక్ నుండి నిర్ధారించబడింది!'],
];

const DICT: Record<Exclude<LangCode, 'hi'>, Record<string, string>> = {
  en: {},
  kn: {},
  te: {},
};

for (const row of ROWS) {
  DICT.en[row[0]] = row[1];
  DICT.kn[row[0]] = row[2];
  DICT.te[row[0]] = row[3];
}

export function translate(lang: LangCode, hindiKey: string): string {
  if (lang === 'hi') return hindiKey;
  return DICT[lang][hindiKey] || hindiKey;
}

export function getPolicies(whatsapp: string): Record<'terms' | 'privacy' | 'refund' | 'contact', { title: string; body: string }> {
  const formattedWa = whatsapp.startsWith('91') && whatsapp.length === 12 ? `+91 ${whatsapp.slice(2)}` : `+${whatsapp}`;
  return {
    terms: {
      title: 'Terms of Use',
      body: `Jarvis is sold as a digital activation license. After your UPI payment is verified, you receive strictly one personal single-use activation code to activate your ID. No APK download link is provided on this website. Codes are for a single customer; sharing or reselling them is not allowed. Prices are in INR and may change. For any issue, contact us on WhatsApp at ${formattedWa}.`,
    },
    privacy: {
      title: 'Privacy Policy',
      body: 'We collect only what is needed for your order: your UTR number, the plan you chose and, if you give it, your WhatsApp number. Payments are made directly by UPI; we never see your UPI PIN. We do not sell your data.',
    },
    refund: {
      title: 'Refund and Cancellation Policy',
      body: `Activation codes are digital goods and are non-refundable once delivered. If money was deducted but you did not receive your activation code, or you were charged twice, contact us on WhatsApp at ${formattedWa} with your UTR number and payment screenshot and we will resolve it or refund the amount.`,
    },
    contact: {
      title: 'Contact Us',
      body: `WhatsApp: ${formattedWa}. Our AI assistant is available 24x7 from the chat button on this page.`,
    },
  };
}
