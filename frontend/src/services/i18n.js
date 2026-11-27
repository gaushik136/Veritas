/**
 * i18n.js — VERITAS Localisation Dictionary
 * Supported languages: en (English), ta (Tamil), hi (Hindi)
 *
 * Usage:
 *   import { t, LANGUAGES } from '../services/i18n.js'
 *   const label = t('analyze', lang)  // e.g. t('analyze', 'ta')
 */

export const LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
]

const TRANSLATIONS = {
  // ---- Navbar -----------------------------------------------------------
  nav_analyze:        { en: 'Analyze', ta: 'ஆய்வு', hi: 'विश्लेषण' },
  nav_history:        { en: 'History', ta: 'வரலாறு', hi: 'इतिहास' },
  api_online:         { en: 'API Online', ta: 'API ஆன்லைன்', hi: 'API ऑनलाइन' },
  api_offline:        { en: 'API Offline', ta: 'API ஆஃப்லைன்', hi: 'API ऑफ़लाइन' },
  api_connecting:     { en: 'Connecting…', ta: 'இணைக்கிறது…', hi: 'कनेक्ट हो रहा है…' },

  // ---- Landing Page -----------------------------------------------------
  eyebrow:            { en: 'News Verification System', ta: 'செய்தி சரிபார்ப்பு அமைப்பு', hi: 'समाचार सत्यापन प्रणाली' },
  hero_subtitle:      { en: 'Independent verification. No assumptions. Every claim traced to real evidence.', ta: 'சுயாதீன சரிபார்ப்பு. எந்த அனுமானமும் இல்லை. ஒவ்வொரு கூற்றும் உண்மையான சான்றுகளுடன் நிரூபிக்கப்படுகிறது.', hi: 'स्वतंत्र सत्यापन। कोई धारणा नहीं। हर दावा वास्तविक साक्ष्य से जुड़ा।' },

  tab_text:           { en: 'Paste Text', ta: 'உரை ஒட்டு', hi: 'टेक्स्ट पेस्ट करें' },
  tab_url:            { en: 'Enter URL', ta: 'URL உள்ளிடு', hi: 'URL दर्ज करें' },
  tab_image:          { en: 'Upload Image', ta: 'படம் பதிவேற்று', hi: 'छवि अपलोड करें' },

  placeholder_text:   { en: 'Paste news text, article content, or any claim to verify…', ta: 'சரிபார்க்க செய்தி உரை, கட்டுரை உள்ளடக்கம் அல்லது எந்த கூற்றையும் ஒட்டவும்…', hi: 'सत्यापित करने के लिए समाचार, लेख या कोई भी दावा यहाँ पेस्ट करें…' },
  placeholder_url:    { en: 'https://example.com/news-article', ta: 'https://example.com/news-article', hi: 'https://example.com/news-article' },

  btn_verify:         { en: 'Verify →', ta: 'சரிபார் →', hi: 'सत्यापित करें →' },
  btn_new_check:      { en: '← New Check', ta: '← புதிய சரிபார்ப்பு', hi: '← नई जाँच' },
  btn_export:         { en: 'Export Report (.md)', ta: 'அறிக்கை ஏற்றுமதி (.md)', hi: 'रिपोर्ट निर्यात करें (.md)' },
  btn_new:            { en: '+ New', ta: '+ புதிய', hi: '+ नई' },
  btn_clear_all:      { en: 'Clear All', ta: 'அனைத்தையும் அழி', hi: 'सभी साफ़ करें' },
  btn_analyze:        { en: 'Analyze an article →', ta: 'ஒரு கட்டுரையை பகுப்பாய் →', hi: 'एक लेख का विश्लेषण करें →' },

  drop_title:         { en: 'Drop an image or click to browse', ta: 'ஒரு படத்தை இழுத்து விடுங்கள் அல்லது உலாவ கிளிக் செய்யுங்கள்', hi: 'कोई छवि छोड़ें या ब्राउज़ करने के लिए क्लिक करें' },
  drop_hint:          { en: 'PNG, JPEG, WebP · Gemini Multimodal Vision', ta: 'PNG, JPEG, WebP · Gemini Multimodal Vision', hi: 'PNG, JPEG, WebP · Gemini Multimodal Vision' },
  sample_image_btn:   { en: 'Load Sample News Headline Image', ta: 'மாதிரி செய்திதலைப்பு படத்தை ஏற்று', hi: 'नमूना समाचार शीर्षक छवि लोड करें' },
  recent_analyses:    { en: 'Recent Analyses', ta: 'சமீபத்திய பகுப்பாய்வுகள்', hi: 'हाल के विश्लेषण' },

  processing:         { en: 'Processing Verification Pipeline…', ta: 'சரிபார்ப்பு பைப்லைன் செயலாக்கம்…', hi: 'सत्यापन पाइपलाइन प्रसंस्करण…' },

  // ---- Pipeline Steps ---------------------------------------------------
  step_extract_url:   { en: 'Fetching Web Article', ta: 'வலை கட்டுரையை பெறுகிறது', hi: 'वेब लेख प्राप्त हो रहा है' },
  step_extract_ocr:   { en: 'Gemini Vision OCR Extraction', ta: 'Gemini Vision OCR பிரித்தெடுத்தல்', hi: 'Gemini Vision OCR निष्कर्षण' },
  step_extract_text:  { en: 'Content Received', ta: 'உள்ளடக்கம் பெறப்பட்டது', hi: 'सामग्री प्राप्त हुई' },
  step_analysis:      { en: 'AI Fact-Checking Analysis', ta: 'AI உண்மை சரிபார்ப்பு பகுப்பாய்வு', hi: 'AI तथ्य-जाँच विश्लेषण' },
  step_ai_detect:     { en: 'AI vs. Human Origin Detection', ta: 'AI vs. மனித தோற்றம் கண்டறிதல்', hi: 'AI बनाम मानव मूल जाँच' },
  step_ml:            { en: 'ML Classifier Grounding', ta: 'ML வகைப்படுத்தி அடித்தளம்', hi: 'ML क्लासिफायर ग्राउंडिंग' },
  step_report:        { en: 'Compiling Final Report', ta: 'இறுதி அறிக்கை தயாரிக்கிறது', hi: 'अंतिम रिपोर्ट संकलित हो रही है' },

  note_fetching:      { en: 'Fetching and parsing content…', ta: 'உள்ளடக்கம் பெறப்பட்டு பகுக்கப்படுகிறது…', hi: 'सामग्री प्राप्त और विश्लेषण हो रही है…' },
  note_claims:        { en: 'Extracting verifiable claims & source evidence…', ta: 'சரிபார்க்கக்கூடிய கூற்றுகள் மற்றும் ஆதாரங்கள் பிரித்தெடுக்கப்படுகின்றன…', hi: 'सत्यापन योग्य दावे और स्रोत साक्ष्य निकाले जा रहे हैं…' },
  note_ml:            { en: 'Querying trained model registry…', ta: 'பயிற்சி பெற்ற மாதிரி பதிவேட்டை வினவுகிறது…', hi: 'प्रशिक्षित मॉडल रजिस्ट्री क्वेरी हो रही है…' },
  note_ai_detect:     { en: 'Analysing linguistic patterns, perplexity & style…', ta: 'மொழியியல் வடிவங்கள், சிக்கலுமை மற்றும் பாணி பகுப்பாய்வு…', hi: 'भाषाई पैटर्न, जटिलता और शैली का विश्लेषण…' },

  // ---- Results Page -----------------------------------------------------
  report_title:       { en: 'Verification & Evidence Report', ta: 'சரிபார்ப்பு மற்றும் சான்று அறிக்கை', hi: 'सत्यापन और साक्ष्य रिपोर्ट' },
  verdict_credible:   { en: 'Verified Credible', ta: 'சரிபார்க்கப்பட்ட நம்பகமான', hi: 'सत्यापित विश्वसनीय' },
  verdict_unverified: { en: 'Unsubstantiated / Inconclusive', ta: 'நிரூபிக்கப்படாத / முடிவற்ற', hi: 'निराधार / अनिर्णायक' },
  verdict_fake:       { en: 'Fabricated / Fake News', ta: 'கட்டுக்கதை / தவறான செய்தி', hi: 'मनगढ़ंत / नकली समाचार' },
  verdict_unavail:    { en: 'Analysis Unavailable', ta: 'பகுப்பாய்வு இல்லை', hi: 'विश्लेषण अनुपलब्ध' },

  section_claims:     { en: 'Fact-Checked Claims & Evidence Breakdown', ta: 'உண்மை சரிபார்க்கப்பட்ட கூற்றுகள் மற்றும் சான்று விவரம்', hi: 'तथ्य-जाँचे गए दावे और साक्ष्य विवरण' },
  section_sources:    { en: 'Authoritative Reference & Debunking Sources', ta: 'அதிகாரப்பூர்வ குறிப்பு மற்றும் மறுப்பு ஆதாரங்கள்', hi: 'आधिकारिक संदर्भ और खंडन स्रोत' },
  section_ai_detect:  { en: 'AI vs. Human Origin Analysis', ta: 'AI vs. மனித தோற்றம் பகுப்பாய்வு', hi: 'AI बनाम मानव मूल विश्लेषण' },
  section_analytics:  { en: 'Verification Process & Analytics', ta: 'சரிபார்ப்பு செயல்முறை மற்றும் பகுப்பாய்வுகள்', hi: 'सत्यापन प्रक्रिया और विश्लेषण' },
  section_preview:    { en: 'Submitted Content Preview', ta: 'சமர்ப்பிக்கப்பட்ட உள்ளடக்க முன்னோட்டம்', hi: 'सबमिट की गई सामग्री पूर्वावलोकन' },

  no_claims:          { en: 'No verifiable claims found', ta: 'சரிபார்க்கக்கூடிய கூற்றுகள் இல்லை', hi: 'कोई सत्यापन योग्य दावे नहीं मिले' },
  no_claims_text:     { en: 'No specific factual assertions could be isolated.', ta: 'குறிப்பிட்ட உண்மை வலியுறுத்தல்கள் எதுவும் தனிமைப்படுத்தப்படவில்லை.', hi: 'कोई विशिष्ट तथ्यात्मक दावे अलग नहीं किए जा सके।' },
  no_sources:         { en: 'No external sources cited', ta: 'வெளிப்புற ஆதாரங்கள் ஏதும் மேற்கோள் காட்டப்படவில்லை', hi: 'कोई बाहरी स्रोत उद्धृत नहीं किए गए' },

  claim_true:         { en: 'Verified True', ta: 'உண்மை என்று நிரூபிக்கப்பட்டது', hi: 'सत्यापित सत्य' },
  claim_fake:         { en: 'Fake / Refuted', ta: 'தவறான / மறுக்கப்பட்ட', hi: 'नकली / खंडित' },
  claim_unverified:   { en: 'Unverified', ta: 'சரிபார்க்கப்படாத', hi: 'असत्यापित' },

  why_fake_label:     { en: '✕ Why this claim is False:', ta: '✕ இந்த கூற்று ஏன் தவறானது:', hi: '✕ यह दावा क्यों गलत है:' },
  evidence_refuted:   { en: '⚖ Debunking Evidence:', ta: '⚖ மறுப்பு சான்றுகள்:', hi: '⚖ खंडन साक्ष्य:' },
  evidence_supported: { en: '✓ Corroborating Evidence:', ta: '✓ உறுதிப்படுத்தும் சான்றுகள்:', hi: '✓ समर्थक साक्ष्य:' },
  evidence_context:   { en: 'ℹ Context & Evidence:', ta: 'ℹ சூழல் மற்றும் சான்றுகள்:', hi: 'ℹ संदर्भ और साक्ष्य:' },
  confidence_label:   { en: 'Verification Confidence', ta: 'சரிபார்ப்பு நம்பகத்தன்மை', hi: 'सत्यापन विश्वास' },
  reference_evidence: { en: 'Reference Evidence:', ta: 'குறிப்பு சான்றுகள்:', hi: 'संदर्भ साक्ष्य:' },
  open_source:        { en: 'Open external source verification', ta: 'வெளிப்புற ஆதார சரிபார்ப்பை திற', hi: 'बाहरी स्रोत सत्यापन खोलें' },

  // ---- History Page -----------------------------------------------------
  history_title:      { en: 'Analysis History', ta: 'பகுப்பாய்வு வரலாறு', hi: 'विश्लेषण इतिहास' },
  history_meta:       { en: 'Stored locally in your browser', ta: 'உங்கள் உலாவியில் உள்நாட்டில் சேமிக்கப்பட்டுள்ளது', hi: 'आपके ब्राउज़र में स्थानीय रूप से संग्रहीत' },
  history_analysis:   { en: 'analysis', ta: 'பகுப்பாய்வு', hi: 'विश्लेषण' },
  history_analyses:   { en: 'analyses', ta: 'பகுப்பாய்வுகள்', hi: 'विश्लेषण' },
  history_empty:      { en: 'No analyses yet', ta: 'இன்னும் பகுப்பாய்வுகள் இல்லை', hi: 'अभी तक कोई विश्लेषण नहीं' },
  history_empty_text: { en: 'Submit an article to get started.', ta: 'தொடங்க ஒரு கட்டுரையை சமர்ப்பிக்கவும்.', hi: 'शुरू करने के लिए एक लेख सबमिट करें।' },
  history_local_note: { en: 'History is stored only in this browser. It is never sent to any server.', ta: 'வரலாறு இந்த உலாவியில் மட்டுமே சேமிக்கப்படுகிறது. எந்த சேவையகத்திற்கும் அனுப்பப்படுவதில்லை.', hi: 'इतिहास केवल इस ब्राउज़र में संग्रहीत है। इसे किसी सर्वर पर नहीं भेजा जाता।' },
  confirm_clear:      { en: 'Clear all analysis history? This cannot be undone.', ta: 'அனைத்து பகுப்பாய்வு வரலாற்றையும் அழிக்கவா? இதை மீயமைக்க முடியாது.', hi: 'सभी विश्लेषण इतिहास साफ़ करें? इसे पूर्ववत नहीं किया जा सकता।' },

  // ---- Language Selector ------------------------------------------------
  lang_label:         { en: 'Output Language', ta: 'வெளியீட்டு மொழி', hi: 'आउटपुट भाषा' },
  output_lang_en:     { en: 'English', ta: 'ஆங்கிலம்', hi: 'अंग्रेज़ी' },
  output_lang_ta:     { en: 'தமிழ்', ta: 'தமிழ்', hi: 'தமிழ்' },
  output_lang_hi:     { en: 'हिन्दी', ta: 'ஹிந்தி', hi: 'हिन्दी' },

  // ---- Errors -----------------------------------------------------------
  err_enter_text:     { en: 'Please enter some news text to analyze.', ta: 'பகுப்பாய்வு செய்ய சில செய்தி உரையை உள்ளிடவும்.', hi: 'विश्लेषण के लिए कुछ समाचार टेक्स्ट दर्ज करें।' },
  err_enter_url:      { en: 'Please enter a valid article URL.', ta: 'சரியான கட்டுரை URL ஐ உள்ளிடவும்.', hi: 'कृपया एक वैध लेख URL दर्ज करें।' },
  err_select_image:   { en: 'Please select or drop an image first.', ta: 'முதலில் ஒரு படத்தை தேர்ந்தெடுங்கள் அல்லது இழுத்து விடுங்கள்.', hi: 'पहले कोई छवि चुनें या ड्रॉप करें।' },
  err_no_content_url: { en: 'No readable article text could be extracted from this URL. Try copying and pasting the text.', ta: 'இந்த URL இலிருந்து படிக்கக்கூடிய கட்டுரை உரை பிரித்தெடுக்க முடியவில்லை. உரையை நகலெடுத்து ஒட்ட முயற்சிக்கவும்.', hi: 'इस URL से पढ़ने योग्य लेख टेक्स्ट निकाला नहीं जा सका। टेक्स्ट कॉपी और पेस्ट करने का प्रयास करें।' },
  err_no_content_img: { en: 'No readable text was detected in the image. Please upload a clear headline or article screenshot.', ta: 'படத்தில் படிக்கக்கூடிய உரை எதுவும் கண்டறியப்படவில்லை. தெளிவான தலைப்பு அல்லது கட்டுரை திரைப்பிடிப்பை பதிவேற்றவும்.', hi: 'छवि में कोई पठनीय टेक्स्ट नहीं मिला। कृपया एक स्पष्ट शीर्षक या लेख स्क्रीनशॉट अपलोड करें।' },
  err_unexpected:     { en: 'An unexpected error occurred during processing.', ta: 'செயலாக்கத்தின் போது எதிர்பாராத பிழை ஏற்பட்டது.', hi: 'प्रसंस्करण के दौरान एक अनपेक्षित त्रुटि हुई।' },

  // ---- Analysis Notice --------------------------------------------------
  analysis_notice:    { en: 'Analysis Notice:', ta: 'பகுப்பாய்வு அறிவிப்பு:', hi: 'विश्लेषण सूचना:' },
  analysis_unavail:   { en: 'Analysis not found', ta: 'பகுப்பாய்வு கிடைக்கவில்லை', hi: 'विश्लेषण नहीं मिला' },
  analysis_cleared:   { en: 'This report may have been cleared from your browser history.', ta: 'இந்த அறிக்கை உங்கள் உலாவி வரலாற்றிலிருந்து அழிக்கப்பட்டிருக்கலாம்.', hi: 'यह रिपोर्ट आपके ब्राउज़र इतिहास से साफ़ की जा सकती थी।' },

  // ---- Ticker -----------------------------------------------------------
  ticker_items: {
    en: ['Independent Verification', 'AI-Powered Analysis', 'URL Fetching', 'Vision OCR', 'Real-Time Evidence', 'Tamil & Hindi Support'],
    ta: ['சுயாதீன சரிபார்ப்பு', 'AI-இயக்கும் பகுப்பாய்வு', 'URL பெறுதல்', 'Vision OCR', 'நிகழ்நேர சான்றுகள்', 'தமிழ் & ஆங்கில ஆதரவு'],
    hi: ['स्वतंत्र सत्यापन', 'AI-संचालित विश्लेषण', 'URL प्राप्ति', 'Vision OCR', 'वास्तविक समय साक्ष्य', 'हिन्दी समर्थन'],
  },

  // ---- Provider / Model tag -------------------------------------------
  provider_groq:      { en: 'Groq', ta: 'Groq', hi: 'Groq' },
  provider_gemini:    { en: 'Gemini', ta: 'Gemini', hi: 'Gemini' },
}

/**
 * Translate a key into the given language.
 * Falls back to English if key or language not found.
 */
export function t(key, lang = 'en') {
  const entry = TRANSLATIONS[key]
  if (!entry) return key
  return entry[lang] || entry['en'] || key
}

/**
 * Get the browser's preferred language if it matches a supported one.
 * Returns 'en' if no match.
 */
export function getBrowserLanguage() {
  const pref = (navigator.language || navigator.languages?.[0] || 'en').slice(0, 2).toLowerCase()
  if (['ta', 'hi'].includes(pref)) return pref
  return 'en'
}

/** Persist and retrieve selected language from localStorage */
const LANG_KEY = 'veritas:lang'

export function saveLanguage(lang) {
  try { localStorage.setItem(LANG_KEY, lang) } catch {}
}

export function loadLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved && ['en', 'ta', 'hi'].includes(saved)) return saved
  } catch {}
  return getBrowserLanguage()
}
