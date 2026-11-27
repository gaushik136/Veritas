/**
 * VERITAS i18n — English (en), Tamil (ta), Hindi (hi)
 * Strictly independent VERITAS Intelligence terminology (no external provider branding).
 */

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ta', label: 'தமிழ்', short: 'TA' },
  { code: 'hi', label: 'हिन्दी', short: 'HI' },
]

export const TRANSLATIONS = {
  // Brand & Shell
  brand_subtitle: { en: 'Information Integrity Platform', ta: 'தகவல் நம்பகத்தன்மை தளம்', hi: 'सूचना सत्यता प्लेटफ़ॉर्म' },
  nav_overview: { en: 'Overview', ta: 'மேலோட்டம்', hi: 'अवलोकन' },
  nav_new_investigation: { en: 'New Investigation', ta: 'புதிய விசாரணை', hi: 'नई जाँच' },
  nav_text: { en: 'Text Investigation', ta: 'உரை விசாரணை', hi: 'टेक्स्ट जाँच' },
  nav_url: { en: 'URL Investigation', ta: 'URL விசாரணை', hi: 'URL जाँच' },
  nav_image: { en: 'Image Investigation', ta: 'பட விசாரணை', hi: 'छवि जाँच' },
  nav_audio: { en: 'Audio Investigation', ta: 'ஒலி விசாரணை', hi: 'ऑडियो जाँच' },
  input_audio: { en: 'Audio', ta: 'ஒலி', hi: 'ऑडियो' },
  nav_ai_detect: { en: 'AI Detection', ta: 'AI கண்டறிதல்', hi: 'AI पहचान' },
  nav_history: { en: 'Investigation History', ta: 'விசாரணை வரலாறு', hi: 'जाँच इतिहास' },
  nav_settings: { en: 'Settings', ta: 'அமைப்புகள்', hi: 'सेटिंग्स' },
  nav_sign_out: { en: 'Sign Out', ta: 'வெளியேறு', hi: 'साइन आउट' },
  search_placeholder: { en: 'Search investigations...', ta: 'விசாரணைகளைத் தேடு...', hi: 'जाँच खोजें...' },
  role_investigator: { en: 'Investigator', ta: 'விசாரணையாளர்', hi: 'जाँचकर्ता' },

  // Login & Registration
  login_h_1: { en: 'Uncover', ta: 'கண்டறி', hi: 'उजागर करें' },
  login_h_2: { en: 'Verify', ta: 'சரிபார்', hi: 'सत्यापित करें' },
  login_h_3: { en: 'Validate', ta: 'உறுதிப்படுத்து', hi: 'प्रमाणित करें' },
  login_desc: {
    en: 'A unified intelligence platform to analyze claims, investigate sources, and detect misinformation.',
    ta: 'கூற்றுகளை பகுப்பாய்வு செய்யவும், ஆதாரங்களை விசாரிக்கவும், தவறான தகவல்களைக் கண்டறியவும் ஒருங்கிணைந்த தளம்.',
    hi: 'दावों का विश्लेषण करने, स्रोतों की जाँच करने और भ्रामक सूचनाओं का पता लगाने के लिए एक एकीकृत प्लेटफ़ॉर्म।',
  },
  feat_claim: { en: 'Claim Analysis', ta: 'கூற்று பகுப்பாய்வு', hi: 'दावा विश्लेषण' },
  feat_source: { en: 'Source review', ta: 'ஆதார ஆய்வு', hi: 'स्रोत समीक्षा' },
  feat_evidence: { en: 'Evidence Insights', ta: 'சான்று நுண்ணறிவு', hi: 'साक्ष्य अंतर्दृष्टि' },
  feat_multilang: { en: 'Multilingual Support', ta: 'பன்மொழி ஆதரவு', hi: 'बहुभाषी समर्थन' },
  tab_sign_in: { en: 'Sign In', ta: 'உள்நுழைக', hi: 'साइन इन' },
  tab_create_account: { en: 'Create Account', ta: 'கணக்கு தொடங்கு', hi: 'खाता बनाएँ' },
  welcome_title: { en: 'Welcome to VERITAS', ta: 'VERITAS-க்கு வரவேற்கிறோம்', hi: 'VERITAS में आपका स्वागत है' },
  welcome_sub: { en: 'Continue to your investigation workspace', ta: 'உங்கள் விசாரணை பணியிடத்திற்கு தொடரவும்', hi: 'अपने जाँच कार्यक्षेत्र में जारी रखें' },
  register_title: { en: 'Create Investigator Profile', ta: 'விசாரணையாளர் சுயவிவரத்தை உருவாக்கு', hi: 'जाँचकर्ता प्रोफ़ाइल बनाएँ' },
  register_sub: { en: 'Set up your local workspace identity', ta: 'உங்கள் உள்ளூர் பணியிட அடையாளத்தை அமைக்கவும்', hi: 'अपनी स्थानीय कार्यक्षेत्र पहचान सेट करें' },
  full_name: { en: 'Full Name', ta: 'முழு பெயர்', hi: 'पूरा नाम' },
  email_label: { en: 'Email Address', ta: 'மின்னஞ்சல் முகவரி', hi: 'ईमेल पता' },
  password_label: { en: 'Password', ta: 'கடவுச்சொல்', hi: 'पासवर्ड' },
  confirm_password: { en: 'Confirm Password', ta: 'கடவுச்சொல்லை உறுதிப்படுத்து', hi: 'पासवर्ड की पुष्टि करें' },
  remember_me: { en: 'Remember me', ta: 'என்னை நினைவில் கொள்', hi: 'मुझे याद रखें' },
  forgot_password: { en: 'Forgot password?', ta: 'கடவுச்சொல் மறந்ததா?', hi: 'पासवर्ड भूल गए?' },
  sign_in_btn: { en: 'Sign In', ta: 'உள்நுழைக', hi: 'साइन इन करें' },
  create_account_btn: { en: 'Create Account', ta: 'கணக்கை உருவாக்கு', hi: 'खाता बनाएँ' },
  auth_preview_notice: {
    en: 'Workspace Preview: Local session profile only. Backend user authentication is not yet enabled.',
    ta: 'பணியிட முன்னோட்டம்: உள்ளூர் அமர்வு சுயவிவரம் மட்டுமே. பின்தள பயனர் அங்கீகாரம் இன்னும் இயக்கப்படவில்லை.',
    hi: 'कार्यक्षेत्र पूर्वावलोकन: केवल स्थानीय सत्र प्रोफ़ाइल। बैकएंड प्रमाणीकरण अभी सक्षम नहीं है।',
  },

  // Overview Dashboard
  overview_title: { en: 'Intelligence Overview', ta: 'நுண்ணறிவு மேலோட்டம்', hi: 'इंटेलिजेंस अवलोकन' },
  overview_sub: { en: 'Your information verification command center.', ta: 'உங்கள் தகவல் சரிபார்ப்பு கட்டளை மையம்.', hi: 'आपका सूचना सत्यापन कमांड सेंटर।' },
  kpi_total: { en: 'Total Investigations', ta: 'மொத்த விசாரணைகள்', hi: 'कुल जाँच' },
  kpi_claims: { en: 'Claims Investigated', ta: 'விசாரிக்கப்பட்ட கூற்றுகள்', hi: 'जाँचे गए दावे' },
  kpi_verified: { en: 'Verified Claims', ta: 'சரிபார்க்கப்பட்ட கூற்றுகள்', hi: 'सत्यापित दावे' },
  kpi_flagged: { en: 'Flagged Claims', ta: 'கொடியிடப்பட்ட கூற்றுகள்', hi: 'चिह्नित दावे' },
  chart_activity: { en: 'Investigation Activity', ta: 'விசாரணை செயல்பாடு', hi: 'जाँच गतिविधि' },
  chart_verdict_dist: { en: 'Verdict Distribution', ta: 'தீர்ப்பு பரவல்', hi: 'निर्णय वितरण' },
  chart_input_dist: { en: 'Input Type Distribution', ta: 'உள்ளீட்டு வகை பரவல்', hi: 'इनपुट प्रकार वितरण' },
  chart_lang_dist: { en: 'Language Distribution', ta: 'மொழி பரவல்', hi: 'भाषा वितरण' },
  empty_overview_title: { en: 'No investigations recorded yet', ta: 'இதுவரை விசாரணைகள் எதுவும் பதிவு செய்யப்படவில்லை', hi: 'अभी तक कोई जाँच दर्ज नहीं है' },
  empty_overview_desc: {
    en: 'Run your first text, URL, or image investigation to populate live verification metrics.',
    ta: 'நேரடி சரிபார்ப்பு அளவீடுகளைப் பார்க்க உங்கள் முதல் உரை, URL அல்லது பட விசாரணையை இயக்கவும்.',
    hi: 'लाइव सत्यापन मेट्रिक्स देखने के लिए अपनी पहली टेक्स्ट, URL या छवि जाँच चलाएँ।',
  },
  start_investigation: { en: 'Start Text Investigation', ta: 'உரை விசாரணையைத் தொடங்கு', hi: 'टेक्स्ट जाँच शुरू करें' },

  // Text Investigation
  text_title: { en: 'Text Investigation', ta: 'உரை விசாரணை', hi: 'टेक्स्ट जाँच' },
  text_sub: { en: 'Analyze news, statements, or articles for credibility.', ta: 'செய்திகள், அறிக்கைகள் அல்லது கட்டுரைகளின் நம்பகத்தன்மையை பகுப்பாய்வு செய்யுங்கள்.', hi: 'विश्वसनीयता के लिए समाचार, बयान या लेखों का विश्लेषण करें।' },
  text_placeholder: { en: 'Paste or type the content you want to investigate...', ta: 'நீங்கள் விசாரிக்க விரும்பும் உள்ளடக்கத்தை இங்கே ஒட்டவும் அல்லது தட்டச்சு செய்யவும்...', hi: 'जिस सामग्री की जाँच करना चाहते हैं उसे यहाँ पेस्ट या टाइप करें...' },
  analysis_scope: { en: 'Analysis Scope', ta: 'பகுப்பாய்வு வரம்பு', hi: 'विश्लेषण दायरा' },
  scope_claims: { en: 'Extract Key Claims', ta: 'முக்கிய கூற்றுகளைப் பிரித்தெடு', hi: 'मुख्य दावे निकालें' },
  scope_evidence: { en: 'Verify with Evidence', ta: 'சான்றுகளுடன் சரிபார்', hi: 'साक्ष्य के साथ सत्यापित करें' },
  scope_credibility: { en: 'Assess Credibility', ta: 'நம்பகத்தன்மையை மதிப்பிடு', hi: 'विश्वसनीयता का आकलन करें' },
  lang_select_label: { en: 'Report Language', ta: 'அறிக்கை மொழி', hi: 'रिपोर्ट भाषा' },
  lang_auto: { en: 'Auto Detect', ta: 'தானியங்கி கண்டறிதல்', hi: 'स्वतः पहचान' },
  btn_clear: { en: 'Clear', ta: 'அழி', hi: 'साफ़ करें' },
  btn_analyze_content: { en: 'Analyse text', ta: 'உள்ளடக்கத்தை பகுப்பாய்', hi: 'सामग्री का विश्लेषण करें' },
  analyzing_content: { en: 'Running VERITAS Intelligence Pipeline…', ta: 'VERITAS நுண்ணறிவு பைப்லைன் இயங்குகிறது…', hi: 'VERITAS इंटेलिजेंस पाइपलाइन चल रही है…' },

  scope_claims_desc: { en: 'Identify factual assertions in the text.', ta: 'உரையில் உள்ள உண்மைக் கூற்றுகளை அடையாளம் காணுங்கள்.', hi: 'टेक्स्ट में तथ्यात्मक दावों की पहचान करें।' },
  scope_evidence_review: { en: 'Review Evidence', ta: 'ஆதாரங்களை ஆராயுங்கள்', hi: 'साक्ष्य की समीक्षा करें' },
  scope_evidence_desc: { en: 'Review evidence for and against each claim.', ta: 'ஒவ்வொரு கூற்றுக்கும் ஆதரவான, எதிரான சான்றுகளை ஆராயுங்கள்.', hi: 'हर दावे के पक्ष और विपक्ष में दिए गए साक्ष्य देखें।' },
  scope_credibility_desc: { en: 'Receive an overall credibility assessment.', ta: 'ஒட்டுமொத்த நம்பகத்தன்மை மதிப்பீட்டைப் பெறுங்கள்.', hi: 'समग्र विश्वसनीयता आकलन प्राप्त करें।' },
  text_source: { en: 'Source text', ta: 'மூல உரை', hi: 'स्रोत टेक्स्ट' },
  text_source_hint: { en: 'Paste an article, statement or claim to investigate.', ta: 'விசாரிக்க வேண்டிய கட்டுரை, அறிக்கை அல்லது கூற்றை ஒட்டுங்கள்.', hi: 'जाँच के लिए कोई लेख, बयान या दावा पेस्ट करें।' },
  text_minimum: { en: '50 characters minimum', ta: 'குறைந்தது 50 எழுத்துகள்', hi: 'कम से कम 50 वर्ण' },
  text_running: { en: 'Analyzing content…', ta: 'உள்ளடக்கம் பகுப்பாய்வு செய்யப்படுகிறது…', hi: 'सामग्री का विश्लेषण हो रहा है…' },
  text_progress: { en: 'Investigation in progress', ta: 'விசாரணை நடைபெறுகிறது', hi: 'जाँच जारी है' },
  text_input_stage: { en: 'Input processing', ta: 'உள்ளீடு செயலாக்கம்', hi: 'इनपुट की तैयारी' },
  text_input_stage_desc: { en: 'Text prepared for analysis', ta: 'பகுப்பாய்வுக்கு உரை தயார்', hi: 'टेक्स्ट विश्लेषण के लिए तैयार है' },
  text_claim_stage: { en: 'Claim & evidence analysis', ta: 'கூற்று மற்றும் சான்றுப் பகுப்பாய்வு', hi: 'दावा और साक्ष्य विश्लेषण' },
  text_claim_stage_desc: { en: 'Claim extraction, assessment and evidence review', ta: 'கூற்றுகளைப் பிரித்தெடுத்தல், மதிப்பீடு மற்றும் சான்று ஆய்வு', hi: 'दावों की पहचान, आकलन और साक्ष्य की समीक्षा' },
  text_report_stage: { en: 'Report generation', ta: 'அறிக்கை உருவாக்கம்', hi: 'रिपोर्ट तैयार करना' },
  text_report_stage_desc: { en: 'Save findings to investigation history', ta: 'முடிவுகளை விசாரணை வரலாற்றில் சேமித்தல்', hi: 'नतीजों को जाँच इतिहास में सहेजना' },
  text_waiting: { en: 'Waiting for the claim and evidence analysis.', ta: 'கூற்று மற்றும் சான்றுப் பகுப்பாய்வு முடிவுக்காகக் காத்திருக்கிறது.', hi: 'दावा और साक्ष्य विश्लेषण की प्रतीक्षा है।' },
  text_supplementary: { en: 'Claim analysis received. Collecting supplementary checks for the report.', ta: 'கூற்றுப் பகுப்பாய்வு கிடைத்தது. அறிக்கைக்கான கூடுதல் முடிவுகள் சேகரிக்கப்படுகின்றன.', hi: 'दावा विश्लेषण मिल गया। रिपोर्ट के लिए अतिरिक्त जाँच के नतीजे जुटाए जा रहे हैं।' },
  text_saving: { en: 'Saving the investigation report.', ta: 'விசாரணை அறிக்கை சேமிக்கப்படுகிறது.', hi: 'जाँच रिपोर्ट सहेजी जा रही है।' },

  // URL Investigation
  url_title: { en: 'URL Investigation', ta: 'URL விசாரணை', hi: 'URL जाँच' },
  url_sub: { en: 'Extract and analyze article content from a web page.', ta: 'வலைப்பக்கத்திலிருந்து கட்டுரை உள்ளடக்கத்தைப் பிரித்தெடுத்து பகுப்பாய்வு செய்யுங்கள்.', hi: 'वेब पेज से लेख सामग्री निकालें और उसका विश्लेषण करें।' },
  url_placeholder: { en: 'https://news.example.com/article', ta: 'https://news.example.com/article', hi: 'https://news.example.com/article' },
  btn_extract_article: { en: 'Extract Article', ta: 'கட்டுரையைப் பிரித்தெடு', hi: 'लेख निकालें' },
  extracting_article: { en: 'Fetching & parsing web article…', ta: 'வலை கட்டுரையைப் பெற்று பகுக்கிறது…', hi: 'वेब लेख प्राप्त और पार्स हो रहा है…' },
  content_extracted: { en: 'Content extracted', ta: 'உள்ளடக்கம் பிரித்தெடுக்கப்பட்டது', hi: 'सामग्री निकाली गई' },
  extracted_preview: { en: 'Extracted Content (Preview)', ta: 'பிரித்தெடுக்கப்பட்ட உள்ளடக்கம் (முன்னோட்டம்)', hi: 'निकाली गई सामग्री (पूर्वावलोकन)' },
  btn_continue_investigation: { en: 'Continue to Investigation', ta: 'விசாரணைக்குத் தொடரவும்', hi: 'जाँच जारी रखें' },
  words_label: { en: 'words', ta: 'சொற்கள்', hi: 'शब्द' },

  // Image Investigation
  image_title: { en: 'Image Investigation', ta: 'பட விசாரணை', hi: 'छवि जाँच' },
  image_sub: { en: 'Extract text from images and verify the claims.', ta: 'படங்களிலிருந்து உரையைப் பிரித்தெடுத்து கூற்றுகளைச் சரிபார்க்கவும்.', hi: 'छवियों से टेक्स्ट निकालें और दावों को सत्यापित करें।' },
  drop_title: { en: 'Drag & drop an image here', ta: 'படத்தை இங்கே இழுத்து விடவும்', hi: 'यहाँ एक छवि खींचें और छोड़ें' },
  drop_or: { en: 'or click to browse', ta: 'அல்லது உலாவ கிளிக் செய்யவும்', hi: 'या ब्राउज़ करने के लिए क्लिक करें' },
  drop_supports: { en: 'Supports JPG, PNG, WEBP, BMP, TIFF (Max 10 MB)', ta: 'JPG, PNG, WEBP, BMP, TIFF (அதிகபட்சம் 10 MB)', hi: 'JPG, PNG, WEBP, BMP, TIFF समर्थित (अधिकतम 10 MB)' },
  btn_extract_text: { en: 'Extract Text', ta: 'உரையைப் பிரித்தெடு', hi: 'टेक्स्ट निकालें' },
  extracting_ocr: { en: 'Running OCR text extraction…', ta: 'OCR உரை பிரித்தெடுத்தல் இயங்குகிறது…', hi: 'OCR टेक्स्ट निष्कर्षण चल रहा है…' },
  extracted_ocr_label: { en: 'Extracted Text (OCR)', ta: 'பிரித்தெடுக்கப்பட்ட உரை (OCR)', hi: 'निकाला गया टेक्स्ट (OCR)' },
  ocr_honest_note: {
    en: 'Visual OCR extracts readable text only; it does not perform forensic image manipulation detection.',
    ta: 'காட்சி OCR படிக்கக்கூடிய உரையை மட்டுமே பிரித்தெடுக்கிறது; இது படத் திருத்த தடயவியல் சோதனை அல்ல.',
    hi: 'विज़ुअल OCR केवल पठनीय टेक्स्ट निकालता है; यह फ़ोरेंसिक छवि छेड़छाड़ पहचान नहीं करता।',
  },

  // Investigation Report
  back_investigations: { en: 'Back to Investigations', ta: 'விசாரணைகளுக்குத் திரும்பு', hi: 'जाँचों पर वापस जाएँ' },
  report_title: { en: 'Investigation Report', ta: 'விசாரணை அறிக்கை', hi: 'जाँच रिपोर्ट' },
  btn_share: { en: 'Share', ta: 'பகிர்', hi: 'साझा करें' },
  btn_export: { en: 'Export', ta: 'ஏற்றுமதி', hi: 'निर्यात' },
  card_assessment: { en: 'Assessment', ta: 'மதிப்பீடு', hi: 'आकलन' },
  card_confidence: { en: 'Confidence Overview', ta: 'நம்பிக்கை மேலோட்டம்', hi: 'विश्वास अवलोकन' },
  verdict_mostly_verified: { en: 'Mostly Verified', ta: 'பெரும்பாலும் சரிபார்க்கப்பட்டது', hi: 'अधिकांशतः सत्यापित' },
  verdict_mixed: { en: 'Unverified / Mixed', ta: 'சரிபார்க்கப்படாத / கலப்பு', hi: 'असत्यापित / मिश्रित' },
  verdict_flagged: { en: 'High Misinformation Risk', ta: 'தவறான தகவல் அபாயம்', hi: 'भ्रामक सूचना जोखिम' },
  verdict_unavail: { en: 'Assessment Unavailable', ta: 'மதிப்பீடு கிடைக்கவில்லை', hi: 'आकलन अनुपलब्ध' },
  tab_claims: { en: 'Claim Analysis', ta: 'கூற்று பகுப்பாய்வு', hi: 'दावा विश्लेषण' },
  tab_sources: { en: 'Evidence & Sources', ta: 'சான்றுகள் & ஆதாரங்கள்', hi: 'साक्ष्य और स्रोत' },
  tab_methodology: { en: 'Methodology', ta: 'வழிமுறை', hi: 'कार्यप्रणाली' },
  tab_limitations: { en: 'Limitations', ta: 'வரம்புகள்', hi: 'सीमाएँ' },
  claim_supported: { en: 'Verified', ta: 'சரிபார்க்கப்பட்டது', hi: 'सत्यापित' },
  claim_refuted: { en: 'False', ta: 'தவறு', hi: 'गलत' },
  claim_unverified: { en: 'Uncertain', ta: 'உறுதியற்றது', hi: 'अनिश्चित' },
  explanation_label: { en: 'Explanation', ta: 'விளக்கம்', hi: 'व्याख्या' },
  key_evidence_label: { en: 'Key Evidence', ta: 'முக்கிய சான்று', hi: 'मुख्य साक्ष्य' },
  why_flagged_label: { en: 'Why Flagged', ta: 'ஏன் கொடியிடப்பட்டது', hi: 'चिह्नित करने का कारण' },

  // AI Detection
  ai_title: { en: 'AI-Origin Assessment', ta: 'AI-தோற்ற மதிப்பீடு', hi: 'AI-मूल आकलन' },
  ai_sub: { en: 'Evaluate linguistic signals for synthetic vs. human-authored patterns.', ta: 'செயற்கை மற்றும் மனித எழுத்து வடிவங்களுக்கான மொழியியல் அறிகுறிகளை மதிப்பிடுங்கள்.', hi: 'सिंथेटिक बनाम मानव-लिखित पैटर्न के लिए भाषाई संकेतों का मूल्यांकन करें।' },
  ai_analyze_btn: { en: 'Assess Origin Signals', ta: 'தோற்ற அறிகுறிகளை மதிப்பிடு', hi: 'मूल संकेतों का आकलन करें' },
  ai_disclaimer: {
    en: 'AI-origin assessment is a probabilistic linguistic analysis and cannot definitively prove authorship. Treat results as indicative signals only.',
    ta: 'AI-தோற்ற மதிப்பீடு என்பது நிகழ்தகவு மொழியியல் பகுப்பாய்வு மட்டுமே; இது உறுதியான ஆதாரம் அல்ல.',
    hi: 'AI-मूल आकलन एक संभाव्य भाषाई विश्लेषण है और यह लेखन को निश्चित रूप से प्रमाणित नहीं कर सकता।',
  },

  // History
  history_title: { en: 'Investigation History', ta: 'விசாரணை வரலாறு', hi: 'जाँच इतिहास' },
  history_sub: { en: 'Review, filter, and reopen locally stored investigation reports.', ta: 'உள்ளூரில் சேமிக்கப்பட்ட விசாரணை அறிக்கைகளைப் பார்க்கவும் மற்றும் வடிகட்டவும்.', hi: 'स्थानीय रूप से संग्रहीत जाँच रिपोर्ट देखें और फ़िल्टर करें।' },
  filter_all: { en: 'All', ta: 'அனைத்தும்', hi: 'सभी' },
  btn_clear_history: { en: 'Clear History', ta: 'வரலாற்றை அழி', hi: 'इतिहास साफ़ करें' },
  btn_view_report: { en: 'View Report', ta: 'அறிக்கையைப் பார்', hi: 'रिपोर्ट देखें' },

  // Settings
  settings_title: { en: 'Settings', ta: 'அமைப்புகள்', hi: 'सेटिंग्स' },
  settings_sub: { en: 'Configure appearance, language, workspace profile, and platform preferences.', ta: 'தோற்றம், மொழி, பணியிட சுயவிவரம் மற்றும் விருப்பத்தேர்வுகளை உள்ளமைக்கவும்.', hi: 'रूप, भाषा, कार्यक्षेत्र प्रोफ़ाइल और प्लेटफ़ॉर्म प्राथमिकताएँ कॉन्फ़िगर करें।' },
  theme_label: { en: 'Appearance Theme', ta: 'தோற்ற தீம்', hi: 'रूप थीम' },
  theme_light: { en: 'Light', ta: 'ஒளி', hi: 'लाइट' },
  theme_dark: { en: 'Dark', ta: 'இருள்', hi: 'डार्क' },
  theme_system: { en: 'System', ta: 'கணினி', hi: 'सिस्टम' },
}

export function t(key, lang = 'en') {
  const entry = TRANSLATIONS[key]
  if (!entry) return key
  return entry[lang] || entry.en || key
}

const LANG_KEY = 'veritas:lang'

export function loadLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'en' || saved === 'ta' || saved === 'hi') return saved
  } catch {}
  return 'en'
}

export function saveLanguage(lang) {
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {}
}
