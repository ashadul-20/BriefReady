import { splitClauses } from './splitClauses.js';

const CONTRAST_BOUNDARY_RE =
  /(?:\bbut\b|\bhowever\b|\bthough\b|\binstead\b|\brather than\b|;|,\s*(?:and\s+)?(?=(?:maybe|perhaps|possibly|no|not|without|skip|exclude|omit|drop)\b))/gi;
const POSITIVE_RESET_RE =
  /,\s*(?:and\s+)?(?:i|we|they|client)?\s*(?:also\s+)?(?:want|need|require|include|add|prefer|must\s+have|would\s+like)\b/gi;

const UNCERTAIN_CUE_RE =
  /\b(?:not\s+(?:yet\s+)?(?:sure|certain|decided|confirmed|finalized|clear)|unsure|undecided|unclear|tbd|to\s+be\s+decided|to\s+be\s+confirmed|still\s+deciding|thinking\s+about|considering|debating|wondering\s+if|open\s+to|haven't\s+decided|have\s+not\s+decided|don't\s+know\s+if|do\s+not\s+know\s+if|whether\s+(?:we|to))\b/i;

const REJECTION_PREFIX_RE =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|won't|will\s+not|wouldn't|shouldn't|can't|cannot)\s+(?:need|want|require|include|add|have|use|build|support)|(?:^|[\s,(])(?:no|without|skip|skipping|exclude|excluding|omit|omitting|drop|dropping|remove|removing|never|avoid|hold\s+off\s+on)\b/i;

const REJECTION_SUFFIX_RE =
  /\b(?:is\s+not|are\s+not|not)\s+(?:needed|required|wanted)\b|\b(?:out\s+of\s+scope|off\s+the\s+table|excluded|skipped)\b/i;

const CONDITIONAL_CUE_RE =
  /\b(?:maybe|perhaps|possibly|potentially|might|could|may\s+(?:want|need|add|include|require)|if\s+(?:possible|needed|budget\s+allows|time\s+permits|feasible|we\s+have|we\s+can)|depending\s+on|optional(?:ly)?|nice\s+to\s+have|nice-to-have|stretch\s+goal|phase\s*2|later\s+on|eventually|down\s+the\s+road|in\s+the\s+future)\b/i;

const QUESTION_UNCERTAIN_PREFIX_RE =
  /^(?:should|do|could|would|can)\s+(?:we|i|it)\b/i;

function titleCase(text) {
  return text.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

/**
 * Declarative universal extraction rules.
 * Ordered within each category from more specific to more general.
 */
const EXTRACTION_RULES = [
  // 1. Project Type
  {
    ruleId: 'project_type.photography_portfolio',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bphotography\s+portfolio(?:\s+(?:website|site))?\b/gi,
    formatValue: () => 'Photography Portfolio',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.ecommerce',
    category: 'project_type',
    field: 'project_type',
    pattern:
      /\b(?:e-?commerce(?:\s+(?:website|site|store|platform|app))?|online\s+(?:store|shop)|(?:digital|retail|merch|clothing|book)\s+store|store(?=\s+(?:selling|to\s+sell|for\s+selling)))\b/gi,
    formatValue: () => 'E-commerce Store',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.portfolio',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bportfolio(?:\s+(?:website|site))?\b/gi,
    formatValue: () => 'Portfolio Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.booking_platform',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:booking|scheduling|appointment)\s+(?:system|platform|website|site|app)\b/gi,
    formatValue: () => 'Booking Platform',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.marketplace',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bmarketplace\b/gi,
    formatValue: () => 'Marketplace',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.mobile_app',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:mobile|(?:ios|android))\s+(?:app|application)\b/gi,
    formatValue: () => 'Mobile Application',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.web_app',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:web|saas|software)\s+(?:app|application|platform)\b/gi,
    formatValue: () => 'Web Application',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.landing_page',
    category: 'project_type',
    field: 'project_type',
    pattern: /\blanding\s+page\b/gi,
    formatValue: () => 'Landing Page',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.portal',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:client|customer|onboarding|admin|member)\s+portal\b/gi,
    formatValue: (m) => titleCase(m),
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.blog',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bblog(?:ging)?\s+(?:website|site|platform)\b/gi,
    formatValue: () => 'Blog Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.dashboard',
    category: 'project_type',
    field: 'project_type',
    pattern: /(?<!\badmin\s+|\bmanager\s+)\b(?:(?:analytics|reporting|sales|metrics|executive|bi|operations)\s+)?dashboard\b/gi,
    formatValue: (m) => titleCase(m),
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.api_backend',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:rest\s+api|graphql\s+api|backend\s+(?:api|service|server)|api\s+(?:backend|service|server))\b/gi,
    formatValue: () => 'API / Backend',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.business_website',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:company|business|corporate|brochure|marketing)\s+(?:website|web\s*site)\b/gi,
    formatValue: (m) => titleCase(m),
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.website',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:website|web\s*site|web\s+portal)\b/gi,
    formatValue: () => 'Website',
    exclusiveCategory: true,
  },

  // 2. Project Description / Purpose
  {
    ruleId: 'project_description.purpose',
    category: 'project_description',
    field: 'project_purpose',
    pattern:
      /\b(?:to|for)\s+(?:showcase|showcasing|sell|selling|display|displaying|manage|managing|track|tracking|automate|automating|onboard|onboarding|book|booking|connect|connecting|promote|promoting)\s+[A-Za-z0-9][A-Za-z0-9\s'"&/-]{1,45}(?=$|[.!?;,]|\s+(?:with|and\s+(?:a|an|the|accept|allow|let|include|support|have|add|provide)|for\s+\$|by\s+|before\s+|in\s+\d))/gi,
    formatValue: (m) => m.trim(),
  },

  // 3. Project Scope
  {
    ruleId: 'scope.mvp',
    category: 'scope',
    field: 'scope_phase',
    pattern: /\b(?:phase\s*1|mvp|minimum\s+viable\s+product|initial\s+version)\b/gi,
    formatValue: () => 'Phase 1 / MVP',
  },
  {
    ruleId: 'scope.lean',
    category: 'scope',
    field: 'scope_size',
    pattern: /\b(?:keep\s+(?:it|phase\s*1)\s+lean|lean\s+scope|small\s+scope|simple\s+version|basic\s+version)\b/gi,
    formatValue: () => 'Lean / Minimal Scope',
  },
  {
    ruleId: 'scope.redesign',
    category: 'scope',
    field: 'scope_type',
    pattern: /\b(?:full\s+redesign|complete\s+redesign|site\s+redesign|website\s+redesign|from\s+scratch)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'scope.page_count',
    category: 'scope',
    field: 'page_count',
    pattern: /\b(?:\d+\s*[- ]?pages?|single[- ]page|one[- ]page)\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'scope.content_volume',
    category: 'scope',
    field: 'content_volume',
    pattern: /\b\d+\s+(?:photos|photographs|images|pictures|projects|products|items)\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'scope.subjective_quality',
    category: 'scope',
    field: 'subjective_quality',
    pattern:
      /\b(?:fully\s+functional|user[- ]friendly|easy\s+to\s+use|super\s+fast|high\s+quality|best\s+in\s+class|world[- ]class|seamless)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'scope.product_nature_digital',
    category: 'scope',
    field: 'product_nature',
    pattern:
      /\b(?:digital\s+(?:products?|goods|downloads?|files?|assets?|art|courses?|templates?|subscriptions?|e-?books?)|e-?books?|online\s+courses?|downloadable\s+(?:products?|files?|goods|templates?|assets?|courses?|e-?books?)|software\s+licenses?|presets?)\b/gi,
    formatValue: () => 'Digital Products',
  },
  {
    ruleId: 'scope.product_nature_physical',
    category: 'scope',
    field: 'product_nature',
    pattern:
      /\b(?:physical(?=\s+(?:and|or)\s+digital\s+(?:products?|goods|items))|physical\s+(?:products?|goods|items|merchandise)|handmade\s+[a-z]+|clothing|apparel|furniture|ceramics|pottery|jewelry|jewellery|merchandise|boxes|parcels|packaged\s+goods|shipped\s+goods|printed\s+(?:books?|posters?|prints))\b/gi,
    formatValue: () => 'Physical Products',
  },

  // 4. Features and Functionality
  {
    ruleId: 'feature.gallery',
    category: 'feature',
    field: 'gallery',
    pattern: /\b(?:(?:photo|image|portfolio)\s+)?(?:gallery|galleries)\b/gi,
    formatValue: () => 'Gallery',
  },
  {
    ruleId: 'feature.contact_form',
    category: 'feature',
    field: 'contact_form',
    pattern: /\b(?:contact|inquiry)\s+forms?\b/gi,
    formatValue: () => 'Contact Form',
  },
  {
    ruleId: 'feature.about_section',
    category: 'feature',
    field: 'about_section',
    pattern: /\babout(?:\s+us)?\s+(?:section|page)\b/gi,
    formatValue: () => 'About Section',
  },
  {
    ruleId: 'feature.online_payment',
    category: 'feature',
    field: 'online_payment',
    pattern:
      /\b(?:pay(?:ment)?s?\s+online|online\s+pay(?:ment)?s?|accept\s+(?:online\s+)?payments?|credit\s+card\s+payments?|pay\s+(?:using|with|via)\s+(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle|credit\s+cards?|cards?))\b/gi,
    formatValue: () => 'Online Payment',
  },
  {
    ruleId: 'feature.shopping_cart',
    category: 'feature',
    field: 'shopping_cart',
    pattern: /\b(?:shopping\s+cart|shopping\s+bag|cart)\b/gi,
    formatValue: () => 'Shopping Cart',
  },
  {
    ruleId: 'feature.checkout',
    category: 'feature',
    field: 'checkout',
    pattern: /\bcheckout(?:\s+(?:flow|process|page))?\b/gi,
    formatValue: () => 'Checkout',
  },
  {
    ruleId: 'feature.product_catalog',
    category: 'feature',
    field: 'product_catalog',
    pattern: /\bproduct\s+(?:catalog|catalogue|listings?|pages?)\b/gi,
    formatValue: () => 'Product Catalog',
  },
  {
    ruleId: 'feature.user_authentication',
    category: 'feature',
    field: 'user_authentication',
    pattern:
      /\b(?:(?:user\s+)?(?:login|sign[- ]?in|sign[- ]?up|registration|authentication)|user\s+accounts?|sso)\b/gi,
    formatValue: () => 'User Authentication',
  },
  {
    ruleId: 'feature.roles_permissions',
    category: 'feature',
    field: 'roles_permissions',
    pattern: /\b(?:role[- ]based\s+access|user\s+roles?|permissions?|admin\s+roles?)\b/gi,
    formatValue: () => 'Roles & Permissions',
  },
  {
    ruleId: 'feature.admin_dashboard',
    category: 'feature',
    field: 'admin_dashboard',
    pattern: /\b(?:admin\s+(?:panel|dashboard|portal)|manager\s+dashboard|back[- ]?office)\b/gi,
    formatValue: () => 'Admin Dashboard',
  },
  {
    ruleId: 'feature.search',
    category: 'feature',
    field: 'search',
    pattern: /\bsearch(?:\s+(?:bar|functionality|feature|box))?(?!\s+engine)\b/gi,
    formatValue: () => 'Search',
  },
  {
    ruleId: 'feature.filtering',
    category: 'feature',
    field: 'filtering',
    pattern: /\b(?:filtering|filters?|sorting)\b/gi,
    formatValue: () => 'Filtering & Sorting',
  },
  {
    ruleId: 'feature.blog',
    category: 'feature',
    field: 'blog',
    pattern: /\bblog(?:\s+(?:section|posts?))?\b/gi,
    formatValue: () => 'Blog',
    skipIfOverlapsCategory: 'project_type',
  },
  {
    ruleId: 'feature.booking',
    category: 'feature',
    field: 'booking',
    pattern: /\b(?:appointment\s+scheduling|calendar\s+booking|booking|reservations?)\b/gi,
    formatValue: () => 'Booking & Scheduling',
    skipIfOverlapsCategory: 'project_type',
  },
  {
    ruleId: 'feature.notifications',
    category: 'feature',
    field: 'notifications',
    pattern: /\b(?:(?:email|push|sms)\s+(?:notifications?|alerts?)|automated\s+emails?)\b/gi,
    formatValue: () => 'Notifications',
  },
  {
    ruleId: 'feature.analytics',
    category: 'feature',
    field: 'analytics',
    pattern: /\b(?:analytics|reporting|reports|metrics\s+dashboard)\b/gi,
    formatValue: () => 'Analytics & Reporting',
  },
  {
    ruleId: 'feature.cms',
    category: 'feature',
    field: 'cms',
    pattern: /\b(?:cms|content\s+management(?:\s+system)?|self[- ]editable)\b/gi,
    formatValue: () => 'Content Management',
  },
  {
    ruleId: 'feature.file_upload',
    category: 'feature',
    field: 'file_upload',
    pattern: /\b(?:(?:file|document|image)\s+uploads?|upload\s+files?)\b/gi,
    formatValue: () => 'File Upload',
  },
  {
    ruleId: 'feature.multi_language',
    category: 'feature',
    field: 'multi_language',
    pattern: /\b(?:multi[- ]?lingual|multi[- ]?language|multiple\s+languages|localization|i18n)\b/gi,
    formatValue: () => 'Multi-language Support',
  },
  {
    ruleId: 'feature.testimonials',
    category: 'feature',
    field: 'testimonials',
    pattern: /\b(?:testimonials?|client\s+reviews?|customer\s+reviews?)\b/gi,
    formatValue: () => 'Reviews & Testimonials',
  },
  {
    ruleId: 'feature.newsletter',
    category: 'feature',
    field: 'newsletter',
    pattern: /\b(?:newsletter(?:\s+signup)?|mailing\s+list|email\s+subscription)\b/gi,
    formatValue: () => 'Newsletter',
  },
  {
    ruleId: 'feature.social_integration',
    category: 'feature',
    field: 'social_integration',
    pattern: /\b(?:social\s+media\s+(?:links|integration|sharing)|instagram\s+feed)\b/gi,
    formatValue: () => 'Social Integration',
  },
  {
    ruleId: 'feature.dark_mode',
    category: 'feature',
    field: 'dark_mode',
    pattern: /\bdark\s+mode\b/gi,
    formatValue: () => 'Dark Mode',
  },
  {
    ruleId: 'feature.data_export',
    category: 'feature',
    field: 'data_export',
    pattern: /\b(?:(?:csv|pdf|excel)\s+exports?|export\s+(?:to\s+)?(?:csv|pdf|excel|data))\b/gi,
    formatValue: () => 'Data Export',
  },
  {
    ruleId: 'feature.seo',
    category: 'feature',
    field: 'seo',
    pattern: /\b(?:seo|search\s+engine\s+optimization)\b/gi,
    formatValue: () => 'SEO',
  },
  {
    ruleId: 'feature.shipping',
    category: 'feature',
    field: 'shipping_fulfilment',
    pattern: /\b(?:shipping|fulfil+ment|delivery\s+(?:rates|zones|tracking)|free\s+shipping)\b/gi,
    formatValue: () => 'Shipping & Fulfilment',
  },
  {
    ruleId: 'feature.inventory',
    category: 'feature',
    field: 'inventory_management',
    pattern: /\b(?:inventory(?:\s+management|\s+tracking)?|stock\s+(?:tracking|management)|order\s+management)\b/gi,
    formatValue: () => 'Inventory & Order Management',
  },
  {
    ruleId: 'feature.api_endpoints',
    category: 'feature',
    field: 'api_endpoints',
    pattern: /\b(?:endpoints?|routes?|webhooks?|crud\s+operations?)\b/gi,
    formatValue: (m) => titleCase(m),
  },

  // 5. Deliverables
  {
    ruleId: 'deliverable.source_code',
    category: 'deliverable',
    field: 'source_code',
    pattern: /\b(?:source\s+code|git\s+repo(?:sitory)?|codebase)\b/gi,
    formatValue: () => 'Source Code',
  },
  {
    ruleId: 'deliverable.design_mockups',
    category: 'deliverable',
    field: 'design_mockups',
    pattern: /\b(?:wireframes?|mockups?|prototypes?|figma\s+designs?|ui\s+designs?)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'deliverable.deployment',
    category: 'deliverable',
    field: 'deployment',
    pattern: /\b(?:deployed\s+(?:site|website|app|application)|production\s+deployment|live\s+deployment)\b/gi,
    formatValue: () => 'Production Deployment',
  },
  {
    ruleId: 'deliverable.documentation',
    category: 'deliverable',
    field: 'documentation',
    pattern: /\b(?:documentation|user\s+guide|handover\s+(?:docs|guide))\b/gi,
    formatValue: () => 'Documentation',
  },
  {
    ruleId: 'deliverable.training',
    category: 'deliverable',
    field: 'training',
    pattern: /\b(?:team\s+training|walkthrough\s+session|onboarding\s+training)\b/gi,
    formatValue: () => 'Training',
  },
  {
    ruleId: 'deliverable.branding',
    category: 'deliverable',
    field: 'branding',
    pattern: /\b(?:logo\s+design|brand\s+guidelines|brand\s+identity)\b/gi,
    formatValue: (m) => titleCase(m),
  },

  // 6. Design Preferences
  {
    ruleId: 'design.visual_style',
    category: 'design',
    field: 'visual_style',
    pattern:
      /\b(?:(?:minimalist|minimal|modern|clean|editorial|sleek|playful|bold|luxury|high[- ]end|corporate|professional|warm|premium)\s+(?:style|look|feel|design|aesthetic|ui|layout|theme)|modern(?=\s+(?:website|site|web\s*app|app|portal|interface))|(?:feel|look)\s+(?:modern|premium)|minimalist\s+design|minimalist|premium|clean\s+ui)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'design.color_palette',
    category: 'design',
    field: 'color_palette',
    pattern:
      /\b(?:earth\s+tones|pastel\s+colors|monochrome|black\s+and\s+white|neutral\s+colors|brand\s+colors|color\s+(?:palette|scheme))\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'design.typography',
    category: 'design',
    field: 'typography',
    pattern: /\b(?:sans[- ]serif|serif\s+fonts?|custom\s+typography|clean\s+typography)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'design.responsive',
    category: 'design',
    field: 'responsive_design',
    pattern:
      /\b(?:mobile[- ]first|mobile[- ]friendly|mobile\s+responsive|responsive\s+design|work(?:s)?\s+on\s+mobile)\b/gi,
    formatValue: () => 'Mobile-friendly / Responsive Design',
  },
  {
    ruleId: 'design.reference',
    category: 'design',
    field: 'design_reference',
    pattern: /\b(?:inspired\s+by|similar\s+to)\s+[A-Za-z0-9][A-Za-z0-9.-]{1,40}\b/gi,
    formatValue: (m) => m.trim(),
  },

  // 7. Deadlines and Durations
  {
    ruleId: 'timeline.deadline',
    category: 'timeline',
    field: 'deadline',
    pattern:
      /\b(?:by|before|until|due)\s+(?:next\s+(?:week|month|quarter|year|monday|tuesday|wednesday|thursday|friday)|this\s+(?:week|month|friday)|end\s+of\s+(?:the\s+)?(?:week|month|quarter|year)|q[1-4](?:\s+\d{4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'timeline.duration',
    category: 'timeline',
    field: 'duration',
    pattern:
      /\b(?:within|in)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:business\s+)?(?:days?|weeks?|months?)\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'timeline.relative_target',
    category: 'timeline',
    field: 'deadline',
    pattern:
      /\b(?:next\s+(?:week|month|quarter)|end\s+of\s+(?:the\s+)?(?:week|month|quarter)|q[1-4]\s+\d{4}|asap|immediately)\b/gi,
    formatValue: (m) => m.trim(),
  },

  // 8. Budget and Pricing
  {
    ruleId: 'budget.range',
    category: 'budget',
    field: 'budget_range',
    pattern:
      /(?:[$€£₹]\s*\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?|\b\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?\s*(?:USD|EUR|GBP|INR))\s*(?:-|–|to)\s*(?:[$€£₹]\s*)?\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?(?:\s*(?:USD|EUR|GBP|INR))?/gi,
    formatValue: (m) => m.trim(),
    exclusiveCategory: true,
  },
  {
    ruleId: 'budget.amount',
    category: 'budget',
    field: 'budget_amount',
    pattern:
      /(?:[$€£₹]\s*\d+(?:,\d+)*(?:\.\d+)?(?:\s*[kKmM])?|\b\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?\s*(?:USD|EUR|GBP|INR|dollars|euros|rupees)\b)/gi,
    formatValue: (m) => m.trim(),
    exclusiveCategory: true,
  },
  {
    ruleId: 'budget.constraint',
    category: 'budget',
    field: 'budget_constraint',
    pattern:
      /\b(?:tight\s+budget|limited\s+budget|small\s+budget|low\s+budget|budget\s+is\s+tight|fixed[- ]price|hourly\s+rate)\b/gi,
    formatValue: (m) => titleCase(m),
    exclusiveCategory: true,
  },

  // 9. Content, Images and Asset Ownership
  {
    ruleId: 'content_assets.images',
    category: 'content_assets',
    field: 'image_assets',
    pattern: /\b(?:all\s+)?(?:photographs|photos|images|pictures|product\s+photos|media\s+assets)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'content_assets.copy',
    category: 'content_assets',
    field: 'copy_content',
    pattern: /\b(?:copywriting|written\s+copy|existing\s+copy|text\s+content|brand\s+assets|product\s+data|spreadsheets?)\b/gi,
    formatValue: (m) => titleCase(m),
  },

  // 10. Responsibilities
  {
    ruleId: 'responsibility.client',
    category: 'responsibility',
    field: 'client_responsibility',
    pattern:
      /\b(?:i(?:'ll|\s+will)|we(?:'ll|\s+will)|client\s+will|our\s+team\s+will)\s+(?:provide|supply|send|write|handle|manage|host|deliver|prepare)\s+[A-Za-z0-9][A-Za-z0-9\s'"&/-]{1,50}(?=$|[.!?;,]|\s+(?:and|but)\s+(?:you|we|i|team|developer))/gi,
    formatValue: (m) => `Client: ${m.trim()}`,
  },
  {
    ruleId: 'responsibility.vendor',
    category: 'responsibility',
    field: 'vendor_responsibility',
    pattern:
      /\b(?:you(?:'ll|\s+will)|team\s+will|developer\s+will|need\s+you\s+to|expect\s+you\s+to)\s+[A-Za-z0-9][A-Za-z0-9\s'"&/-]{1,50}(?=$|[.!?;,]|\s+(?:and|but)\s+(?:you|we|i|team|developer))/gi,
    formatValue: (m) => `Vendor: ${m.trim()}`,
  },
  {
    ruleId: 'responsibility.hosting',
    category: 'responsibility',
    field: 'hosting',
    pattern: /\b(?:hosting|host\s+(?:it|the\s+(?:site|website|app))|self[- ]host(?:ed|ing)?)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'responsibility.domain',
    category: 'responsibility',
    field: 'domain',
    pattern: /\b(?:domain(?:\s+name)?|custom\s+domain|own\s+(?:the\s+)?domain)\b/gi,
    formatValue: (m) => titleCase(m),
  },

  // 11. Payment Provider Configuration & General Technology Preferences (explicit mentions only)
  {
    ruleId: 'payment.provider',
    category: 'payment',
    field: 'payment_provider',
    pattern: /\b(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle)\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'technology.explicit',
    category: 'technology',
    field: 'technology_preference',
    pattern:
      /\b(?:React(?:\.js)?|Next\.js|Vue(?:\.js)?|Nuxt|Angular|Svelte|Astro|Tailwind(?:\s+CSS)?|TypeScript|JavaScript|Node\.js|Express|Python|Django|Flask|FastAPI|Ruby\s+on\s+Rails|PHP|Laravel|WordPress|WooCommerce|Shopify|Webflow|Squarespace|Wix|PostgreSQL|MySQL|MongoDB|SQLite|Firebase|Supabase|AWS|Vercel|Netlify|Cloudflare|Docker|HubSpot|Salesforce|GraphQL|REST\s+API|iOS|Android)\b/gi,
    formatValue: (m) => m.trim(),
  },

  // 12. Constraints and Dependencies
  {
    ruleId: 'constraint.compliance_security',
    category: 'constraint',
    field: 'compliance_security',
    pattern: /\b(?:gdpr|hipaa|pci[- ]dss|soc\s*2|wcag(?:\s+2\.\d)?|ssl|https\s+only)(?:\s+compliant)?\b/gi,
    formatValue: (m) => m.replace(/\s+compliant$/i, '').toUpperCase(),
  },
  {
    ruleId: 'constraint.dependency',
    category: 'constraint',
    field: 'dependency',
    pattern:
      /\b(?:(?:must\s+(?:integrate|connect|sync)\s+with|depends\s+on|requires\s+access\s+to)\s+[A-Za-z0-9][A-Za-z0-9\s,'"&/-]{1,45}(?=$|[.!?;])|no\s+third[- ]party\s+(?:plugins|trackers)|existing\s+(?:crm|erp|server|database))\b/gi,
    formatValue: (m) => m.trim(),
  },
  {
    ruleId: 'constraint.data_refresh',
    category: 'constraint',
    field: 'data_refresh',
    pattern:
      /\b(?:real[- ]?time|live\s+(?:updates|data|sync)|hourly\s+refresh|daily\s+sync|refresh\s+(?:rate|interval))\b/gi,
    formatValue: (m) => titleCase(m),
  },

  // 13. Explicit Acceptance Criteria
  {
    ruleId: 'acceptance_criteria.explicit',
    category: 'acceptance_criteria',
    field: 'acceptance_criterion',
    pattern:
      /\b(?:must\s+load\s+in\s+(?:under|less\s+than)\s+[A-Za-z0-9\s.]{2,25}|lighthouse\s+(?:score\s+)?(?:of\s+)?\d+\+?|\d+(?:\.\d+)?%\s+uptime|must\s+support\s+\d[\d,]*\s+concurrent\s+users|zero\s+data\s+loss|acceptance\s+criteria:\s*[^.!?\n;]{3,60})\b/gi,
    formatValue: (m) => m.trim(),
  },
];

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function getLocalSegmentBounds(clauseText, matchStart, matchEnd) {
  let segStart = 0;
  let segEnd = clauseText.length;

  // Find the nearest contrast boundary or positive verb reset before matchStart.
  for (const regex of [CONTRAST_BOUNDARY_RE, POSITIVE_RESET_RE]) {
    regex.lastIndex = 0;
    let m;
    while ((m = regex.exec(clauseText)) !== null) {
      if (m.index < matchStart) {
        const boundaryPos = regex === POSITIVE_RESET_RE ? m.index : m.index + m[0].length;
        if (boundaryPos > segStart) {
          segStart = boundaryPos;
        }
      } else if (m.index >= matchEnd && m.index < segEnd) {
        segEnd = m.index;
      }
    }
  }

  return { segStart, segEnd };
}

function resolveDisposition(clauseText, matchStart, matchEnd) {
  const { segStart, segEnd } = getLocalSegmentBounds(clauseText, matchStart, matchEnd);
  const localPrefix = clauseText.slice(segStart, matchStart);
  const localSuffix = clauseText.slice(matchEnd, segEnd);
  const trailingText = clauseText.slice(matchEnd);

  // Check explicit uncertainty first (including trailing ", but not yet decided").
  if (UNCERTAIN_CUE_RE.test(localPrefix) || UNCERTAIN_CUE_RE.test(localSuffix)) {
    return 'uncertain';
  }
  if (/^\s*[,—-]?\s*(?:but\s+)?(?:not\s+(?:yet\s+)?(?:sure|decided|confirmed|finalized)|tbd|unsure|undecided)\b/i.test(trailingText)) {
    return 'uncertain';
  }
  if (clauseText.trim().endsWith('?') && QUESTION_UNCERTAIN_PREFIX_RE.test(clauseText.trim())) {
    return 'uncertain';
  }

  // Check explicit rejection in local segment (never crossing a contrast boundary).
  if (REJECTION_PREFIX_RE.test(localPrefix) || REJECTION_SUFFIX_RE.test(localSuffix)) {
    return 'explicitly_rejected';
  }

  // Check conditional phrasing.
  if (CONDITIONAL_CUE_RE.test(localPrefix) || CONDITIONAL_CUE_RE.test(localSuffix)) {
    return 'conditional';
  }

  return 'requested';
}

const NON_MEANINGFUL_GAP_WORDS = new Set([
  // Pronouns & determiners
  'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'they', 'them', 'their',
  'it', 'its', 'this', 'that', 'these', 'those', 'a', 'an', 'the',
  // Conjunctions & prepositions
  'and', 'or', 'but', 'so', 'yet', 'nor', 'for', 'with', 'without', 'to',
  'from', 'in', 'on', 'at', 'by', 'of', 'as', 'into', 'onto', 'about',
  'around', 'over', 'under', 'per', 'via', 'plus', 'than', 'then',
  // Auxiliaries & copulas
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does',
  'did', "don't", "doesn't", "didn't", 'have', 'has', 'had', 'can', 'could',
  'will', 'would', 'shall', 'should', 'may', 'might', 'must', "won't",
  "can't", 'cannot', 'let', "let's", "i'll", "we'll", "you'll", "it's",
  "we're", "i'm",
  // Adverbs & conversational fillers
  'there', 'here', 'what', 'which', 'who', 'if', 'when', 'where', 'while',
  'whether', 'also', 'too', 'very', 'just', 'only', 'really', 'actually',
  'basically', 'please', 'pls', 'hi', 'hello', 'hey', 'thanks', 'thank',
  // Request / framing words & disposition modifiers
  'need', 'needs', 'want', 'wants', 'require', 'requires', 'required',
  'include', 'includes', 'including', 'add', 'adding', 'build', 'building',
  'create', 'creating', 'make', 'making', 'design', 'designing', 'develop',
  'developing', 'deliver', 'delivering', 'delivery', 'launch', 'launching',
  'use', 'using', 'support', 'supporting', 'allow', 'allowing', 'enable',
  'enabling', 'provide', 'providing', 'supply', 'supplying', 'handle',
  'handling', 'sell', 'selling', 'sold', 'expect', 'prefer', 'preferred', 'budget', 'pricing', 'price',
  'cost', 'timeline', 'deadline', 'target', 'scope', 'style', 'look', 'feel',
  'project', 'customers', 'customer', 'users', 'user', 'clients', 'client',
  // Polarity & uncertainty modifiers
  'no', 'not', 'never', 'none', 'skip', 'skipping', 'exclude', 'excluding',
  'omit', 'omitting', 'drop', 'dropping', 'remove', 'removing', 'avoid',
  'hold', 'off', 'table', 'maybe', 'perhaps', 'possibly', 'potentially',
  'probably', 'likely', 'unsure', 'undecided', 'unclear', 'decided',
  'confirmed', 'finalized', 'sure', 'certain', 'tbd', 'yet', 'still',
  'deciding', 'considering', 'debating', 'thinking', 'wondering', 'open',
  'optional', 'optionally', 'nice', 'stretch', 'goal', 'later', 'eventually',
  'future', 'possible', 'feasible', 'allows', 'permits', 'depending',
]);

const EDGE_TRIM_PUNCTUATION_RE = /[\s.,;:!?()[\]"'“”’—–-]/;
const LEADING_CONNECTOR_RE = /^(?:and|or|but|plus|also|then|so|with|for)\b\s*/i;
const TRAILING_CONNECTOR_RE = /\s+\b(?:and|or|with|plus|for|the|a|an)$/i;

function mergeIntervals(intervals) {
  if (intervals.length === 0) {
    return [];
  }
  const sorted = [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [sorted[0]];

  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  return merged;
}

function splitGapByDelimiters(text, gapStart, gapEnd) {
  const segments = [];
  let segStart = gapStart;

  for (let i = gapStart; i < gapEnd; i += 1) {
    if (text[i] === ',' || text[i] === ';') {
      if (i > segStart) {
        segments.push([segStart, i]);
      }
      segStart = i + 1;
    }
  }

  if (gapEnd > segStart) {
    segments.push([segStart, gapEnd]);
  }

  return segments;
}

function trimGapSegment(text, rawStart, rawEnd) {
  let start = rawStart;
  let end = rawEnd;

  const trimEdges = () => {
    while (start < end && EDGE_TRIM_PUNCTUATION_RE.test(text[start])) {
      start += 1;
    }
    while (end > start && EDGE_TRIM_PUNCTUATION_RE.test(text[end - 1])) {
      end -= 1;
    }
  };

  trimEdges();

  let changed = true;
  while (changed && start < end) {
    changed = false;
    const slice = text.slice(start, end);

    const leadMatch = slice.match(LEADING_CONNECTOR_RE);
    if (leadMatch) {
      start += leadMatch[0].length;
      trimEdges();
      changed = true;
      continue;
    }

    const trailMatch = slice.match(TRAILING_CONNECTOR_RE);
    if (trailMatch) {
      end -= trailMatch[0].length;
      trimEdges();
      changed = true;
    }
  }

  return [start, end];
}

function isMeaningfulFragment(fragment) {
  const words = fragment.match(/[A-Za-z0-9]+(?:'[A-Za-z]+)?/g) ?? [];
  if (words.length === 0) {
    return false;
  }

  return words.some((word) => !NON_MEANINGFUL_GAP_WORDS.has(word.toLowerCase()));
}

function extractUnmatchedFragments(clause, candidates) {
  const localIntervals = candidates.map((c) => [
    c.start - clause.start,
    c.end - clause.start,
  ]);
  const merged = mergeIntervals(localIntervals);

  const gaps = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      gaps.push([cursor, start]);
    }
    cursor = Math.max(cursor, end);
  }
  if (cursor < clause.text.length) {
    gaps.push([cursor, clause.text.length]);
  }

  const fragments = [];
  for (const [gapStart, gapEnd] of gaps) {
    const subSegments = splitGapByDelimiters(clause.text, gapStart, gapEnd);
    for (const [subStart, subEnd] of subSegments) {
      const [trimmedStart, trimmedEnd] = trimGapSegment(
        clause.text,
        subStart,
        subEnd
      );
      if (trimmedEnd <= trimmedStart) {
        continue;
      }

      const fragment = clause.text.slice(trimmedStart, trimmedEnd);
      if (!isMeaningfulFragment(fragment)) {
        continue;
      }

      fragments.push({
        field: 'uninterpreted_fragment',
        category: 'uninterpreted',
        value: fragment,
        disposition: 'uncertain',
        evidence: fragment,
        start: clause.start + trimmedStart,
        end: clause.start + trimmedEnd,
        clauseId: clause.id,
        ruleId: 'fallback.uninterpreted_fragment',
      });
    }
  }

  return fragments;
}

function extractClauseCandidates(clause) {
  const candidates = [];

  for (const rule of EXTRACTION_RULES) {
    rule.pattern.lastIndex = 0;
    let match;

    while ((match = rule.pattern.exec(clause.text)) !== null) {
      const matchText = match[0];
      if (!matchText) {
        rule.pattern.lastIndex += 1;
        continue;
      }

      // Trim any leading/trailing whitespace captured accidentally while preserving offsets.
      let localStart = match.index;
      let localEnd = match.index + matchText.length;
      while (localStart < localEnd && /\s/.test(clause.text[localStart])) {
        localStart += 1;
      }
      while (localEnd > localStart && /\s/.test(clause.text[localEnd - 1])) {
        localEnd -= 1;
      }

      if (localEnd <= localStart) {
        continue;
      }

      const absStart = clause.start + localStart;
      const absEnd = clause.start + localEnd;
      const evidence = clause.text.slice(localStart, localEnd);

      // Skip overlapping matches within the same exclusive category or same category+field.
      const overlapsSame = candidates.some((existing) => {
        if (!rangesOverlap(absStart, absEnd, existing.start, existing.end)) {
          return false;
        }
        if (rule.exclusiveCategory && existing.category === rule.category) {
          return true;
        }
        if (rule.skipIfOverlapsCategory && existing.category === rule.skipIfOverlapsCategory) {
          return true;
        }
        return existing.category === rule.category && existing.field === rule.field;
      });

      if (overlapsSame) {
        continue;
      }

      const disposition = resolveDisposition(clause.text, localStart, localEnd);

      candidates.push({
        field: rule.field,
        category: rule.category,
        value: rule.formatValue(evidence),
        disposition,
        evidence,
        start: absStart,
        end: absEnd,
        clauseId: clause.id,
        ruleId: rule.ruleId,
      });
    }
  }

  if (candidates.length === 0) {
    candidates.push({
      field: 'uninterpreted_statement',
      category: 'uninterpreted',
      value: clause.text,
      disposition: 'uncertain',
      evidence: clause.text,
      start: clause.start,
      end: clause.end,
      clauseId: clause.id,
      ruleId: 'fallback.uninterpreted',
    });
  } else {
    candidates.push(...extractUnmatchedFragments(clause, candidates));
  }

  candidates.sort((a, b) => a.start - b.start || a.end - b.end);
  return candidates;
}

/**
 * Extract explicit candidate project requirements from the original client message
 * without inferring unstated features, technologies, or missing checklist items.
 *
 * @param {string} rawRequest
 * @param {Array<{ id: string, text: string, start: number, end: number }>} [clauses]
 * @returns {Array<object>}
 */
export function extractRequirements(rawRequest, clauses = null) {
  if (typeof rawRequest !== 'string' || rawRequest.length === 0) {
    return [];
  }

  const resolvedClauses = Array.isArray(clauses) ? clauses : splitClauses(rawRequest);
  if (resolvedClauses.length === 0) {
    return [];
  }

  const allCandidates = [];
  for (const clause of resolvedClauses) {
    allCandidates.push(...extractClauseCandidates(clause));
  }

  return allCandidates.map((candidate, index) => ({
    id: `req-${String(index + 1).padStart(3, '0')}`,
    ...candidate,
  }));
}
