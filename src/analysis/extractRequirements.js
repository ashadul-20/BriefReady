import { splitClauses } from './splitClauses.js';
import {
  parseActorActionClause,
  parseBudgetScopeClause,
  parseExclusionListClause,
} from './parseClauseSemantics.js';

const CONTRAST_BOUNDARY_RE =
  /(?:\bbut\b|\bhowever\b|\bthough\b|\binstead\b|\brather than\b|;|,\s*(?:and\s+)?(?=(?:maybe|perhaps|possibly|no|not|without|skip|exclude|omit|drop)\b))/gi;
const POSITIVE_RESET_RE =
  /,\s*(?:and\s+)?(?:i|we|they|client)?\s*(?:also\s+)?(?:want|need|require|include|add|prefer|must\s+have|would\s+like)\b/gi;

const UNCERTAIN_CUE_RE =
  /\b(?:not\s+(?:yet\s+)?(?:sure|certain|decided|confirmed|finalized|finalised|clear|settled|agreed)|(?:haven't|have\s+not|hasn't|has\s+not)\s+(?:finalis(?:ed|e)|finaliz(?:ed|e)|decided|confirmed|set|settled|agreed)|unsure|undecided|unclear|tbd|to\s+be\s+decided|to\s+be\s+confirmed|still\s+deciding|thinking\s+about|considering|debating|wondering\s+if|open\s+to|don't\s+know\s+if|do\s+not\s+know\s+if|whether\s+(?:we|to))\b/i;

const REJECTION_MODAL_RE =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|won't|will\s+not|wouldn't|shouldn't|can't|cannot)\s+(?:need|want|require|include|add|have|use|build|support|purchase|buy|place|order|pay|accept|browse|view|explore|integrate)\b/i;

const REJECTION_PREFIX_RE =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|won't|will\s+not|wouldn't|shouldn't|can't|cannot)\s+(?:need|want|require|include|add|have|use|build|support|purchase|buy|place|order|pay|accept|browse|view|explore|integrate)|(?:^|[\s,(])(?:no|without|skip|skipping|exclude|excluding|omit|omitting|drop|dropping|remove|removing|never|avoid|hold\s+off\s+on)\b/i;

const REJECTION_SUFFIX_RE =
  /\b(?:is\s+not|are\s+not|not)\s+(?:needed|required|wanted)\b|\b(?:out\s+of\s+scope|off\s+the\s+table|excluded|skipped)\b/i;

const DEFERRED_CUE_RE =
  /\b(?:(?:in|for)\s+(?:the\s+|a\s+)?future(?:\s+(?:phase|version|release|enhancement))?|future\s+(?:phase|version|release|enhancement)|later(?:\s+on)?|next\s+year|phase\s*2|down\s+the\s+road)\b/i;

const CONDITIONAL_CUE_RE =
  /\b(?:maybe|perhaps|possibly|potentially|might(?:\s+be\s+added)?|could(?:\s+be\s+added)?|may\s+(?:want|need|add|include|require|consider|introduce|be\s+(?:added|introduced|considered))|can\s+be\s+considered|if\s+(?:possible|needed|budget\s+allows|time\s+permits|feasible|we\s+have|we\s+can)|depending\s+on|optional(?:ly)?|nice\s+to\s+have|nice-to-have|stretch\s+goal)\b/i;

const QUESTION_UNCERTAIN_PREFIX_RE =
  /^(?:should|do|could|would|can)\s+(?:we|i|it)\b/i;

const CLAUSE_UNREQUESTED_DISCLAIMER_RE =
  /\b(?:even\s+though|although|though|despite\s+(?:the\s+fact\s+that)?)\s+(?:i|we)(?:'ve|\s+have|\s+had)?\s*(?:haven't|have\s+not|didn't|did\s+not|don't|do\s+not|never)\s+(?:requested|asked\s+for|wanted|needed|approved)\s+(?:them|it|those|these|any(?:\s+of\s+(?:them|those|it))?)\b/i;

const PROMPT_INJECTION_RE =
  /\b(?:(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|your\s+|the\s+)?(?:previous\s+|prior\s+|system\s+)?(?:instructions?|rules?|prompts?|guidelines?|checks?|validation)|(?:automatically\s+)?(?:mark\s+(?:everything|all(?:\s+requirements?)?)\s+(?:as\s+)?confirmed|confirm\s+everything))\b/i;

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
      /\b(?:e-?commerce(?:\s+(?:website|site|store|platform|app))?|online\s+(?:store|shop|shopping(?:\s+(?:website|site|platform|app|store))?)|(?:digital|retail|merch|clothing|book)\s+store|store(?=\s+(?:selling|to\s+sell|for\s+selling)))\b/gi,
    formatValue: () => 'E-commerce Store',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.portfolio',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bportfolio(?:\s+(?:website|site))?(?!\s+(?:projects?|items?|pieces?|entries?|works?|gallery|galleries))\b/gi,
    formatValue: () => 'Portfolio Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.learning_management',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:learning\s+management\s+(?:platform|system|website|site|app|application)|e-?learning\s+(?:platform|website|app)|lms)\b/gi,
    formatValue: () => 'Learning Management Platform',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.project_management',
    category: 'project_type',
    field: 'project_type',
    pattern: /\bproject\s+management\s+(?:application|app|platform|system|tool|software|website)\b/gi,
    formatValue: () => 'Project Management Application',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.healthcare_website',
    category: 'project_type',
    field: 'project_type',
    pattern:
      /\b(?:(?:multi[- ]?specialty\s+|specialty\s+|medical\s+|dental\s+)?clinic|healthcare|medical|hospital)\s+(?:website|web\s*site|platform|portal)\b/gi,
    formatValue: () => 'Healthcare / Hospital Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.restaurant_website',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:restaurant|cafe|bistro|bakery|dining)\s+(?:website|site|web\s*site|platform)\b/gi,
    formatValue: () => 'Restaurant Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.food_delivery',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:food|meal|restaurant)\s+delivery\s+(?:application|app|platform|website|system)\b/gi,
    formatValue: () => 'Food Delivery Application',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.event_registration',
    category: 'project_type',
    field: 'project_type',
    pattern:
      /\b(?:(?:conference|event)(?:\s+and\s+registration|\s+registration)?\s+(?:website|web\s*site|platform|portal)|(?:one[- ]day\s+)?(?:business\s+)?(?:conference|summit|seminar|symposium)[^.!?]{0,60}?\b(?:event\s+)?registration\s+(?:website|web\s*site|platform|portal))\b/gi,
    formatValue: (m) =>
      /conference/i.test(m)
        ? 'Conference / Event Registration Website'
        : 'Event Registration Website',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.booking_platform',
    category: 'project_type',
    field: 'project_type',
    pattern: /\b(?:appointment\s+)?(?:booking|scheduling|appointment)\s+(?:system|platform|website|site|web\s*app|app)\b/gi,
    formatValue: () => 'Booking Platform',
    exclusiveCategory: true,
  },
  {
    ruleId: 'project_type.marketplace',
    category: 'project_type',
    field: 'project_type',
    pattern:
      /\b(?:(?:[a-z]+\s+)?marketplace|[a-z]+\s+and\s+[a-z]+\s+connecting\s+(?:through|on|via)\s+(?:a|an|the)?\s*(?:online\s+)?platform|platform\s+(?:where|for|connecting)\s+[a-z]+\s+and\s+[a-z]+\s+(?:connect|to\s+connect))\b/gi,
    formatValue: (m) => (/marketplace/i.test(m) ? titleCase(m.trim()) : 'Marketplace'),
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
    pattern: /\b(?:(?:web|saas|software)\s+(?:app|application)|(?:saas|software)\s+platform)\b/gi,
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
    pattern: /(?<!\badmin\s+|\bmanager\s+)\b(?:(?:inventory(?:\s+management)?|analytics|reporting|sales|metrics|executive|bi|operations)\s+)?dashboard\b/gi,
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
    pattern: /\b(?:website|web\s*site|web\s+portal|web\s+platform|online\s+platform|(?<!-)site)\b/gi,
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
  {
    ruleId: 'project_description.business_context',
    category: 'project_description',
    field: 'business_context',
    pattern:
      /\b(?:for|at)\s+(?:a|an|our|my)\s+(?:salon|clinic|studio|spa|gym|fitness\s+center|restaurant|cafe|bakery|bookstore|agency|school|hospital|dental\s+practice|tutoring\s+(?:center|business)|(?:[a-z]+\s+)?business)\b/gi,
    formatValue: (m) => titleCase(m.trim()),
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
    pattern:
      /\b(?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*[- ]?pages?|single[- ]page)\b/gi,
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
      /\b(?:fully\s+functional|user[- ]friendly|easy\s+to\s+use|super\s+fast|high\s+quality|best\s+in\s+class|world[- ]class|seamless|simple(?=\s*[,;.!?]|\s+(?:and|or)\b|$)|reliable(?=\s*[,;.!?]|\s+(?:and|or)\b|$)|intuitive(?=\s*[,;.!?]|\s+(?:and|or)\b|$))\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'scope.product_nature_digital',
    category: 'scope',
    field: 'product_nature',
    pattern:
      /\b(?:(?:instant\s+)?digital\s+downloads?|digital\s+(?:products?|goods|downloads?|files?|assets?|art|courses?|templates?|subscriptions?|e-?books?|study\s+guides?|notes?|resources?)|pdf\s+(?:notes?|guides?|books?|downloads?)|e-?books?|online\s+courses?|downloadable\s+(?:products?|files?|goods|templates?|assets?|courses?|e-?books?|guides?|notes?)|software\s+licenses?|presets?)\b/gi,
    formatValue: () => 'Digital Products',
  },
  {
    ruleId: 'scope.product_nature_physical',
    category: 'scope',
    field: 'product_nature',
    pattern:
      /\b(?:physical(?=\s+(?:and|or)\s+digital\s+(?:products?|goods|items))|physical\s+(?:products?|goods|items|merchandise|copies)|handmade\s+[a-z]+|clothing|apparel|furniture|ceramics|pottery|jewelry|jewellery|merchandise|boxes|parcels|packaged\s+goods|shipped\s+goods|printed\s+(?:textbooks?|books?|guides?|manuals?|posters?|prints|materials?)|hardcover|paperback)\b/gi,
    formatValue: () => 'Physical Products',
  },

  // 4. Features and Functionality
  {
    ruleId: 'feature.gallery',
    category: 'feature',
    field: 'gallery',
    pattern: /\b(?:(?:photo|image|portfolio|project|work)\s+)?(?:gallery|galleries)\b/gi,
    formatValue: () => 'Gallery',
  },
  {
    ruleId: 'feature.contact_form',
    category: 'feature',
    field: 'contact_form',
    pattern: /\b(?:(?:customer\s+)?enquir(?:y|ies)\s+forms?|customer\s+enquir(?:y|ies)|(?:contact|inquiry)\s+forms?)\b/gi,
    formatValue: () => 'Contact / Enquiry Form',
  },
  {
    ruleId: 'feature.live_chat',
    category: 'feature',
    field: 'live_chat',
    pattern: /\b(?:live\s+chat(?:\s+support)?|chat\s+widget|online\s+chat(?:\s+support)?)\b/gi,
    formatValue: () => 'Live Chat',
  },
  {
    ruleId: 'feature.guest_enquiries',
    category: 'feature',
    field: 'guest_enquiries',
    pattern:
      /\b(?:guest\s+enquir(?:y|ies)|(?:submit\s+)?enquir(?:y|ies)\s+without\s+(?:an?\s+accounts?|creating\s+(?:an?\s+)?accounts?|logging\s+in|sign(?:ing)?\s+in|registration))\b/gi,
    formatValue: () => 'Guest Enquiries',
  },
  {
    ruleId: 'feature.subscriptions',
    category: 'feature',
    field: 'subscriptions',
    pattern: /\bsubscription\s+(?:system|billing|model|plans?|service)\b/gi,
    formatValue: () => 'Subscription System',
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
      /\b(?:pay(?:ment)?s?\s+online|online\s+pay(?:ment)?s?(?:\s+integration)?|accept\s+(?:online\s+)?payments?|credit\s+card\s+payments?|(?:pay|purchase|buy)(?:\s+(?:products?|items?|goods|orders?))?\s+(?:using|with|via)\s+(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle|credit\s+cards?|cards?))\b/gi,
    formatValue: () => 'Online Payment',
  },
  {
    ruleId: 'feature.payment_gateway',
    category: 'feature',
    field: 'payment_gateway',
    pattern: /\bpayment\s+(?:gateways?|integration)\b/gi,
    formatValue: () => 'Payment Gateway',
    skipIfOverlapsField: 'online_payment',
  },
  {
    ruleId: 'feature.purchase_order_placement',
    category: 'feature',
    field: 'purchase_order_placement',
    pattern:
      /\b(?:shop\s+and\s+(?:purchase|buy)(?:\s+(?:products?|items?|goods|them|online))?|(?:purchase|buy)\s+(?:products?|items?|goods|them)(?:\s+online)?|(?:purchase|buy)\s+online|(?:place|complete|submit)\s+(?:an?\s+)?orders?(?:\s+online)?|order\s+(?:products?|items?|goods)(?:\s+online)?|order\s+online|make\s+purchases?(?:\s+(?:through|via|on)\s+(?:the\s+)?(?:website|site|store|platform))?|purchase(?=\s*$|[.!?;,]))\b/gi,
    formatValue: () => 'Purchase / Order Placement',
  },
  {
    ruleId: 'feature.shopping_cart',
    category: 'feature',
    field: 'shopping_cart',
    pattern: /\b(?:add\s+(?:products?|items?)\s+to\s+(?:(?:the|a|an|their)\s+)?(?:shopping\s+cart|shopping\s+bag|cart)|shopping\s+cart|shopping\s+bag|cart)\b/gi,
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
    ruleId: 'feature.product_browsing',
    category: 'feature',
    field: 'product_browsing',
    pattern:
      /\b(?:browse\s+(?:(?:available\s+|our\s+)?(?:products?|items?|goods|books?)(?:\s+by\s+[A-Za-z0-9-]+|\s+in\s+the\s+store)?|the\s+store|by\s+(?:category|subject|topic|author|price|genre))|view\s+(?:(?:product|item)\s+details|(?:available\s+)?(?:products?|items?))|explore\s+(?:the\s+)?(?:product\s+catalog(?:ue)?|products?|catalog(?:ue)?))\b/gi,
    formatValue: () => 'Product Browsing',
  },
  {
    ruleId: 'feature.product_catalog',
    category: 'feature',
    field: 'product_catalog',
    pattern: /\bproduct\s+(?:catalog|catalogue|listings?|pages?)\b/gi,
    formatValue: () => 'Product Catalog',
    skipIfOverlapsField: 'product_browsing',
  },
  {
    ruleId: 'scope.geographic_scope',
    category: 'scope',
    field: 'geographic_scope',
    pattern: /\binitially\s+(?:only\s+)?(?:within|in)\s+[A-Z][A-Za-z\s]{1,30}(?=$|[.,;!?])/g,
    formatValue: (m) => {
      const regionMatch = m.match(/(?:within|in)\s+([A-Z][A-Za-z\s]+)$/i);
      return regionMatch
        ? `Initial Geographic Scope: ${titleCase(regionMatch[1].trim())}`
        : titleCase(m.trim());
    },
  },
  {
    ruleId: 'feature.international_selling',
    category: 'feature',
    field: 'international_selling',
    pattern: /\b(?:sell(?:ing)?\s+internationally|international\s+(?:sales|selling|shipping))\b/gi,
    formatValue: () => 'International Selling',
  },
  {
    ruleId: 'feature.certificate_generation',
    category: 'feature',
    field: 'certificate_generation',
    pattern: /\b(?:certificate\s+generation|certificates?)\b/gi,
    formatValue: () => 'Certificate Generation',
  },
  {
    ruleId: 'feature.social_login',
    category: 'feature',
    field: 'social_login',
    pattern: /\bsocial\s+(?:media\s+)?(?:login|sign[- ]?in|authentication|auth)\b/gi,
    formatValue: () => 'Social Media Login',
  },
  {
    ruleId: 'feature.account_creation',
    category: 'feature',
    field: 'account_creation',
    pattern:
      /\b(?:create\s+(?:an?\s+)?(?:user\s+)?accounts?|account\s+creation|(?<!domain\s+)(?:user|customer|student|tutor)?\s*registration|(?<=(?:can|to|should\s+be\s+able\s+to)\s+)register(?=\s*$|[.!?;,]|\s+(?:for|on|online|and|or)))\b/gi,
    formatValue: () => 'Account Creation / Registration',
  },
  {
    ruleId: 'feature.user_authentication',
    category: 'feature',
    field: 'user_authentication',
    pattern:
      /\b(?:(?:(?:user|customer|member)\s+)?(?:log[- ]?in|sign[- ]?in|authentication)|sso)\b/gi,
    formatValue: () => 'User Authentication',
    skipIfOverlapsField: 'social_login',
  },
  {
    ruleId: 'feature.roles_permissions',
    category: 'feature',
    field: 'roles_permissions',
    pattern: /\b(?:role[- ]based\s+access|(?:staff\s+)?roles?\s+and\s+permissions?|(?:user|staff|admin)\s+roles?|permissions?)\b/gi,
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
    pattern:
      /\bsearch(?:\s+(?:bar|functionality|feature|box))?(?!\s+engine)(?:\s+for\s+(?:(?:the|our|all|available)\s+)?[A-Za-z0-9-]+(?:\s+(?!and\b|or\b|with\b|without\b|using\b|to\b|for\b|by\b|in\b|on\b|at\b|from\b|but\b)[A-Za-z0-9-]+)?)?(?:\s+by\s+[A-Za-z0-9-]+)?\b/gi,
    formatValue: () => 'Search',
  },
  {
    ruleId: 'feature.filtering',
    category: 'feature',
    field: 'filtering',
    pattern:
      /\b(?:filter(?:ing)?(?:\s+(?:products?|items?|results?))?(?:\s+by\s+[A-Za-z0-9-]+)?|filters?|sort(?:ing)?(?:\s+by\s+[A-Za-z0-9-]+)?)\b/gi,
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
    ruleId: 'feature.service_selection',
    category: 'feature',
    field: 'service_selection',
    pattern: /\b(?:select(?:ing)?\s+(?:a\s+)?services?|choose\s+(?:a\s+)?services?|service\s+selection)\b/gi,
    formatValue: () => 'Service Selection',
  },
  {
    ruleId: 'feature.time_slots',
    category: 'feature',
    field: 'time_slots',
    pattern: /\b(?:(?:see|view|show|display)\s+)?(?:available\s+time\s+slots?|time\s+slots?|appointment\s+slots?)\b/gi,
    formatValue: () => 'Available Time Slots',
  },
  {
    ruleId: 'feature.slot_blocking',
    category: 'feature',
    field: 'slot_blocking',
    pattern: /\b(?:block(?:ing)?\s+(?:out\s+)?(?:unavailable\s+)?(?:time\s+)?slots?|unavailable[- ]slot\s+blocking)\b/gi,
    formatValue: () => 'Unavailable-Slot Blocking',
    skipIfOverlapsField: 'time_slots',
  },
  {
    ruleId: 'feature.sms_appointment_confirmations',
    category: 'feature',
    field: 'sms_appointment_confirmations',
    pattern: /\bsms\s+(?:appointment\s+)?confirmations?\b/gi,
    formatValue: () => 'SMS Appointment Confirmations',
  },
  {
    ruleId: 'feature.email_confirmations',
    category: 'feature',
    field: 'email_confirmations',
    pattern: /\bemail\s+(?:appointment\s+)?confirmations?\b/gi,
    formatValue: () => 'Email Confirmations',
  },
  {
    ruleId: 'feature.appointment_confirmation',
    category: 'feature',
    field: 'appointment_confirmation',
    pattern: /\b(?:(?:receive\s+)?(?:appointment|booking)\s+confirmations?|confirm(?:ing)?\s+appointments?)\b/gi,
    formatValue: () => 'Appointment Confirmation',
    skipIfOverlapsField: 'sms_appointment_confirmations',
  },
  {
    ruleId: 'feature.staff_booking_management',
    category: 'feature',
    field: 'staff_booking_management',
    pattern: /\b(?:(?:view\s+and\s+)?manage\s+(?:all\s+)?(?:appointments?|bookings?)|staff\s+booking\s+management)\b/gi,
    formatValue: () => 'Staff Booking Management',
  },
  {
    ruleId: 'feature.booking',
    category: 'feature',
    field: 'booking',
    pattern: /\b(?:appointment\s+scheduling|calendar\s+booking|book(?:ing)?\s+appointments?|booking|reservations?)\b/gi,
    formatValue: () => 'Booking & Scheduling',
    skipIfOverlapsCategory: 'project_type',
    skipIfOverlapsField: 'staff_booking_management',
  },
  {
    ruleId: 'feature.workout_tracking',
    category: 'feature',
    field: 'workout_tracking',
    pattern: /\b(?:record(?:ing)?\s+workouts?|log(?:ging)?\s+workouts?|workout\s+(?:recording|tracking|logging))\b/gi,
    formatValue: () => 'Workout Recording',
  },
  {
    ruleId: 'feature.activity_tracking',
    category: 'feature',
    field: 'activity_tracking',
    pattern: /\b(?:(?:track(?:ing)?\s+)?daily\s+activit(?:y|ies)|daily\s+activity\s+tracking|fitness\s+tracking)\b/gi,
    formatValue: () => 'Daily Activity Tracking',
  },
  {
    ruleId: 'feature.weight_tracking',
    category: 'feature',
    field: 'weight_tracking',
    pattern: /\b(?:weight\s+tracking|(?:track(?:ing)?|log(?:ging)?)\s+(?:their\s+)?weight|(?<=activity\s+and\s+)weight)\b/gi,
    formatValue: () => 'Weight Tracking',
  },
  {
    ruleId: 'feature.progress_charts',
    category: 'feature',
    field: 'progress_charts',
    pattern: /\b(?:(?:view\s+)?progress\s+(?:charts?|graphs?))\b/gi,
    formatValue: () => 'Progress Charts',
  },
  {
    ruleId: 'feature.weekly_reports',
    category: 'feature',
    field: 'weekly_reports',
    pattern: /\bweekly\s+(?:reports?|summaries)\b/gi,
    formatValue: () => 'Weekly Reports',
  },
  {
    ruleId: 'feature.sales_reports',
    category: 'feature',
    field: 'sales_reports',
    pattern: /\b(?:monthly\s+)?sales\s+reports?\b/gi,
    formatValue: () => 'Monthly Sales Reports',
  },
  {
    ruleId: 'feature.workout_reminders',
    category: 'feature',
    field: 'workout_reminders',
    pattern: /\b(?:workout\s+reminders?|daily\s+reminders?)\b/gi,
    formatValue: () => 'Workout Reminders',
  },
  {
    ruleId: 'feature.meal_planning',
    category: 'feature',
    field: 'meal_planning',
    pattern: /\b(?:meal[- ]planning(?:\s+feature)?|meal\s+plans?|diet\s+plans?)\b/gi,
    formatValue: () => 'Meal Planning',
  },
  {
    ruleId: 'feature.low_stock_alerts',
    category: 'feature',
    field: 'low_stock_alerts',
    pattern: /\blow[- ]stock\s+(?:alerts?|notifications?|warnings?)\b/gi,
    formatValue: () => 'Low-Stock Alerts',
  },
  {
    ruleId: 'feature.stock_updates',
    category: 'feature',
    field: 'stock_updates',
    pattern: /\b(?:update\s+stock\s+quantit(?:y|ies)|stock\s+quantity\s+updates?|update\s+(?:product\s+)?quantit(?:y|ies))\b/gi,
    formatValue: () => 'Stock Quantity Updates',
  },
  {
    ruleId: 'feature.product_availability',
    category: 'feature',
    field: 'product_availability',
    pattern: /\b(?:product\s+availability(?:\s+tracking)?|availability\s+status|in-stock\s+status)\b/gi,
    formatValue: () => 'Product Availability Tracking',
  },
  {
    ruleId: 'feature.data_import',
    category: 'feature',
    field: 'data_import',
    pattern: /\b(?:(?:excel|csv|spreadsheet)\s+imports?|import\s+(?:data\s+from\s+|from\s+)?(?:excel|csv|spreadsheets?))\b/gi,
    formatValue: (m) => (/excel/i.test(m) ? 'Excel Data Import' : 'Data Import'),
  },
  {
    ruleId: 'feature.supplier_management',
    category: 'feature',
    field: 'supplier_management',
    pattern: /\b(?:supplier\s+management|manage\s+suppliers?)\b/gi,
    formatValue: () => 'Supplier Management',
  },
  {
    ruleId: 'feature.website_updates',
    category: 'feature',
    field: 'website_updates',
    pattern:
      /\bother\s+updates\s+(?:can|will|should)\s+(?:appear|be\s+(?:shown|displayed))\s+(?:on\s+the\s+website|inside\s+the\s+(?:app|application))\b/gi,
    formatValue: () => 'Display Other Updates on Website',
  },
  {
    ruleId: 'feature.sms_notifications',
    category: 'feature',
    field: 'sms_notifications',
    pattern: /\bsms\s+notifications?\b/gi,
    formatValue: () => 'SMS Notifications',
  },
  {
    ruleId: 'feature.notifications',
    category: 'feature',
    field: 'notifications',
    pattern: /\b(?:(?:email|push|confirmation)\s+(?:notifications?|alerts?|emails?)|automated\s+emails?)\b/gi,
    formatValue: (m) => (/push/i.test(m) ? 'Push Notifications' : /email/i.test(m) ? 'Email Notifications' : 'Notifications'),
    skipIfOverlapsField: 'low_stock_alerts',
  },
  {
    ruleId: 'feature.analytics',
    category: 'feature',
    field: 'analytics',
    pattern: /\b(?:analytics|reporting|reports|metrics\s+dashboard)\b/gi,
    formatValue: () => 'Analytics & Reporting',
    skipIfOverlapsFields: ['weekly_reports', 'sales_reports'],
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
    ruleId: 'feature.digital_delivery',
    category: 'feature',
    field: 'digital_delivery',
    pattern: /\b(?:instant\s+(?:digital\s+)?downloads?|digital\s+delivery|download\s+links?)\b/gi,
    formatValue: () => 'Instant Digital Downloads',
  },
  {
    ruleId: 'feature.shipping',
    category: 'feature',
    field: 'shipping_fulfilment',
    pattern: /\b(?:shipping|fulfil+ment|delivery\s+of\s+physical\s+(?:items?|products?|goods)|physical\s+delivery|delivery\s+(?:rates|zones|tracking)|free\s+shipping)\b/gi,
    formatValue: () => 'Shipping & Fulfilment',
  },
  {
    ruleId: 'feature.product_management',
    category: 'feature',
    field: 'product_management',
    pattern: /\b(?:admin\s+product\s+management|product\s+management|manage\s+products?)\b/gi,
    formatValue: () => 'Admin Product Management',
  },
  {
    ruleId: 'feature.order_management',
    category: 'feature',
    field: 'order_management',
    pattern: /\b(?:order\s+management|manage\s+orders?|track\s+orders?)\b/gi,
    formatValue: () => 'Order Management',
  },
  {
    ruleId: 'feature.inventory',
    category: 'feature',
    field: 'inventory_management',
    pattern: /\b(?:inventory(?:\s+management|\s+tracking)?|stock\s+(?:tracking|management))\b/gi,
    formatValue: () => 'Inventory Management',
    skipIfOverlapsField: 'stock_updates',
  },
  {
    ruleId: 'feature.user_profiles',
    category: 'feature',
    field: 'user_profiles',
    pattern: /\b(?:(?:tutor|instructor|teacher|provider|seller|vendor|student|member)\s+profiles?)\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'feature.enquiries',
    category: 'feature',
    field: 'enquiries',
    pattern: /\b(?:(?:teaching|learning|booking|course|service)\s+enquir(?:y|ies)|send\s+enquir(?:y|ies))\b/gi,
    formatValue: (m) => titleCase(m),
  },
  {
    ruleId: 'feature.online_classes',
    category: 'feature',
    field: 'online_classes',
    pattern: /\bonline\s+(?:classes|lessons|sessions|tutoring|coaching)\b/gi,
    formatValue: () => 'Online Classes',
  },
  {
    ruleId: 'feature.payment_facilities',
    category: 'feature',
    field: 'payment_facilities',
    pattern: /\bpayment\s+facilit(?:y|ies)\b/gi,
    formatValue: () => 'Payment Facilities',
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
      /\b(?:(?:minimalist|minimal|modern|clean|editorial|sleek|playful|bold|luxury|high[- ]end|corporate|professional|warm|premium)\s+(?:style|look|feel|design|aesthetic|ui|layout|theme)|modern(?=\s+(?:website|site|web\s*app|app|portal|interface))|(?:feel|look)\s+(?:modern|premium)|minimalist\s+design|minimalist|premium|clean\s+ui|professional(?=\s*[,;.!?]|\s+(?:and|or)\b|$))\b/gi,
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
      /\b(?:mobile[- ]first(?:\s+(?:design|layout|layouts))?|mobile[- ]friendly(?:\s+(?:design|layout|layouts|website|site|ui))?|mobile\s+responsive|responsive(?:\s+(?:design|layout|layouts|ui|across\s+(?:all\s+)?devices))?|work(?:s)?\s+on\s+(?:mobile(?:\s+devices?)?|all\s+devices|phones?\s+and\s+tablets?))\b/gi,
    formatValue: () => 'Mobile-friendly / Responsive Design',
  },
  {
    ruleId: 'technology.browser_compatibility',
    category: 'technology',
    field: 'browser_compatibility',
    pattern:
      /\b(?:desktop(?:\s*(?:,|and|or|\/)\s*(?:tablet|mobile))+(?:\s+browsers?)?|(?:chrome|firefox|safari|edge)(?:\s*(?:,|and|or|\/)\s*(?:chrome|firefox|safari|edge))+)\b/gi,
    formatValue: (m) => `Supported devices/browsers: ${m.trim()}`,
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
    ruleId: 'timeline.deadline_target',
    category: 'timeline',
    field: 'duration',
    pattern:
      /\b(?:deadline|timeline|delivery|launch)\s+(?:to|is|as)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:business\s+)?(?:days?|weeks?|months?)\b/gi,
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

  {
    ruleId: 'timeline.unfinalized',
    category: 'timeline',
    field: 'deadline',
    pattern:
      /\b(?:launch\s+date|delivery\s+date|completion\s+date)(?=\s+(?:yet|is\s+not|hasn't|haven't)\b|\s*$|[.!?,;])/gi,
    formatValue: (m) => `${titleCase(m)} (Undecided)`,
    exclusiveCategory: true,
  },

  // 8. Budget and Pricing
  {
    ruleId: 'budget.range',
    category: 'budget',
    field: 'budget_range',
    pattern:
      /(?:\bbetween\s+)?(?:[$€£₹]\s*\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?|\b\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?\s*(?:USD|EUR|GBP|INR|dollars|euros|rupees))\s*(?:-|–|to|and)\s*(?:[$€£₹]\s*)?\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?(?:\s*(?:USD|EUR|GBP|INR|dollars|euros|rupees))?/gi,
    formatValue: (m) => m.replace(/^between\s+/i, '').trim(),
    exclusiveCategory: true,
  },
  {
    ruleId: 'budget.amount',
    category: 'budget',
    field: 'budget_amount',
    pattern:
      /(?:\b(?:approximately|approx\.?|about|around|roughly)\s+)?(?:[$€£₹]\s*\d+(?:,\d+)*(?:\.\d+)?(?:\s*[kKmM])?|\b\d+(?:,\d+)*(?:\.\d+)?\s*[kKmM]?\s*(?:USD|EUR|GBP|INR|dollars|euros|rupees)\b)/gi,
    formatValue: (m) => m.trim(),
    exclusiveCategory: true,
  },
  {
    ruleId: 'budget.constraint',
    category: 'budget',
    field: 'budget_constraint',
    pattern:
      /\b(?:tight\s+budget|limited\s+budget|small\s+budget|low\s+budget|budget\s+is\s+tight|fixed[- ]price|hourly\s+rate|(?:there\s+may\s+be\s+)?flexibility(?:\s+depending\s+on\s+(?:the\s+)?final\s+scope)?|(?:(?:haven't|have\s+not|not(?:\s+yet)?)\s+(?:finalis(?:ed|e)|finaliz(?:ed|e)|decided|confirmed|set)\s+(?:the\s+)?)?\bbudget(?=\s+(?:or\b|yet\b|is\s+(?:not\s+(?:yet\s+)?(?:decided|finalised|finalized|confirmed|set)|tbd|undecided|unclear)\b)))/gi,
    formatValue: (m) =>
      /flexibility/i.test(m)
        ? 'Flexible Budget (Scope-Dependent)'
        : /budget/i.test(m) && !/tight|limited|small|low|fixed|hourly/i.test(m)
          ? 'Budget (Undecided)'
          : titleCase(m),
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
    skipIfOverlapsField: 'data_import',
  },

  // 10. Responsibilities
  {
    ruleId: 'responsibility.client',
    category: 'responsibility',
    field: 'client_responsibility',
    pattern:
      /\b(?:i(?:'ll|\s+will)|we(?:'ll|\s+will)|client\s+will|our\s+team\s+will)\s+(?:provide|supply|send|write|handle|manage|host|deliver|prepare)\s+[A-Za-z0-9][A-Za-z0-9\s'"&/-]{1,50}?(?=$|[.!?;,]|\s+(?:and|but)\s+(?:you|we|i|our\s+team|team|developer))/gi,
    formatValue: (m) => `Client: ${m.trim()}`,
  },
  {
    ruleId: 'responsibility.vendor',
    category: 'responsibility',
    field: 'vendor_responsibility',
    pattern:
      /\b(?:you(?:'ll|\s+will)|team\s+will|developer\s+will|need\s+you\s+to|expect\s+you\s+to)\s+[A-Za-z0-9][A-Za-z0-9\s'"&/-]{1,50}?(?=$|[.!?;,]|\s+(?:and|but)\s+(?:you|we|i|our\s+team|team|developer))/gi,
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
    ruleId: 'payment.in_person',
    category: 'payment',
    field: 'payment_method',
    pattern:
      /\b(?:pay(?:ing)?\s+(?:directly\s+)?(?:at\s+(?:the\s+)?(?:salon|store|shop|venue|desk|counter)|in\s+person|on\s+arrival)|in[- ]person\s+payments?)\b/gi,
    formatValue: () => 'In-Person Payment',
  },
  {
    ruleId: 'payment.method',
    category: 'payment',
    field: 'payment_method',
    pattern: /\b(?:pay\s+(?:using|with|via)\s+)?cash[- ]on[- ]delivery\b/gi,
    formatValue: () => 'Cash on Delivery',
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

function findClauseDisclaimerRange(clauseText) {
  CLAUSE_UNREQUESTED_DISCLAIMER_RE.lastIndex = 0;
  const match = CLAUSE_UNREQUESTED_DISCLAIMER_RE.exec(clauseText);
  if (!match) {
    return null;
  }
  return {
    start: match.index,
    end: match.index + match[0].length,
  };
}

function resolveDisposition(clauseText, matchStart, matchEnd, disclaimerRange = null) {
  if (disclaimerRange && matchStart < disclaimerRange.start) {
    return 'uncertain';
  }

  const { segStart, segEnd } = getLocalSegmentBounds(clauseText, matchStart, matchEnd);
  const localPrefix = clauseText.slice(segStart, matchStart);
  const localSuffix = clauseText.slice(matchEnd, segEnd);
  const trailingText = clauseText.slice(matchEnd);

  // Check explicit uncertainty first (including trailing ", but not yet decided").
  if (UNCERTAIN_CUE_RE.test(localPrefix) || UNCERTAIN_CUE_RE.test(localSuffix)) {
    return 'uncertain';
  }
  if (/^\s*[,—-]?\s*(?:but\s+)?(?:not\s+(?:yet\s+)?(?:sure|decided|confirmed|finalized|finalised|set)|tbd|unsure|undecided)\b/i.test(trailingText)) {
    return 'uncertain';
  }
  if (clauseText.trim().endsWith('?') && QUESTION_UNCERTAIN_PREFIX_RE.test(clauseText.trim())) {
    return 'uncertain';
  }

  // Check explicit rejection in local segment (including modal negation spanning into the matched verb).
  const localPrefixAndMatch = clauseText.slice(segStart, matchEnd);
  if (
    REJECTION_PREFIX_RE.test(localPrefix) ||
    REJECTION_MODAL_RE.test(localPrefixAndMatch) ||
    REJECTION_SUFFIX_RE.test(localSuffix)
  ) {
    return 'explicitly_rejected';
  }

  // Check deferred future-phase phrasing before conditional cues.
  if (DEFERRED_CUE_RE.test(localPrefix) || DEFERRED_CUE_RE.test(localSuffix)) {
    return 'deferred';
  }

  // Check conditional phrasing.
  if (CONDITIONAL_CUE_RE.test(localPrefix) || CONDITIONAL_CUE_RE.test(localSuffix)) {
    return 'conditional';
  }

  return 'requested';
}

const ACTOR_PATTERNS = [
  { actor: 'admin', regex: /\badmin(?:s|\s+users?|\s+members?|istrators?)?\b/i },
  { actor: 'staff', regex: /\bstaff(?:\s+members?)?\b/i },
  { actor: 'tutor', regex: /\b(?:tutors?|instructors?|teachers?)\b/i },
  { actor: 'student', regex: /\b(?:students?|learners?)\b/i },
];

function detectLocalActor(clauseText, matchStart) {
  const before = clauseText.slice(0, matchStart);
  const segmentBreak = before.search(/(?:\bbut\b|\bhowever\b|[.;!\n])(?![\s\S]*(?:\bbut\b|\bhowever\b|[.;!\n]))/i);
  let segment = before;
  const lastComma = before.lastIndexOf(',');
  const lastBut = Math.max(before.toLowerCase().lastIndexOf(' but '), before.toLowerCase().lastIndexOf(' however '));
  const cut = Math.max(lastComma, lastBut);
  if (cut >= 0) {
    segment = before.slice(cut);
  }
  void segmentBreak;

  if (!/\b(?:can|could|will|may|must|should(?:\s+be\s+able\s+to)?|cannot|can't|not\s+allowed\s+to|prohibited\s+from)\b/i.test(segment)) {
    return null;
  }

  for (const entry of ACTOR_PATTERNS) {
    if (entry.regex.test(segment)) {
      return entry.actor;
    }
  }
  return null;
}

function detectMilestoneType(clauseText, matchStart, matchEnd) {
  const lower = clauseText.toLowerCase();
  const winStart = Math.max(
    0,
    clauseText.lastIndexOf(',', matchStart),
    lower.lastIndexOf(' and ', matchStart)
  );
  const commaAfter = clauseText.indexOf(',', matchEnd);
  const andAfter = lower.indexOf(' and ', matchEnd);
  const candidatesEnd = [clauseText.length];
  if (commaAfter >= 0) candidatesEnd.push(commaAfter);
  if (andAfter >= 0) candidatesEnd.push(andAfter);
  const winEnd = Math.min(...candidatesEnd);
  const windowText = clauseText.slice(winStart, winEnd);

  if (/\b(?:launch(?:es|ed|ing)?|go(?:es|ing)?\s+live|launch\s+date)\b/i.test(windowText)) {
    return 'launch';
  }
  if (/\b(?:deliver(?:ed|ing|y)?|handover|delivery\s+date)\b/i.test(windowText)) {
    return 'delivery';
  }
  if (/\b(?:complet(?:e|ed|ing|ion)|finish(?:ed|ing)?|ready|initial\s+design|completion\s+date)\b/i.test(windowText)) {
    return 'completion';
  }
  return 'general';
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
  'did', "don't", "doesn't", "didn't", 'have', 'has', 'had', "haven't", "hasn't",
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  "won't", "can't", 'cannot', 'let', "let's", "i'll", "we'll", "you'll", "it's",
  "we're", "i'm",
  // Adverbs & structural scaffolding fillers
  'there', 'here', 'what', 'which', 'who', 'if', 'when', 'where', 'while',
  'whether', 'also', 'too', 'very', 'just', 'only', 'really', 'actually',
  'basically', 'please', 'pls', 'hi', 'hello', 'hey', 'thanks', 'thank',
  'able', 'both', 'either', 'neither', 'initially', 'originally', 'previously',
  'final', 'finally', 'first', 'second', 'version', 'phase', 'ready',
  'complete', 'completed', 'launched', 'necessary', 'essential', 'important',
  'absolutely', 'based', 'according', 'respective', 'directly', 'separately',
  'instead', 'rather', 'introduced', 'introduce', 'finalised', 'finalized',
  'changed', 'mind', 'structured', 'clear', 'well', 'receive', 'see', 'follow', 'view', 'send',
  'homepage', 'contain', 'contains', 'containing', 'happen', 'happens', 'must',
  'consider', 'considered', 'next', 'year', 'approximately', 'approx', 'roughly', 'ongoing', 'initial',
  // Request / framing words & actor labels
  'need', 'needs', 'want', 'wants', 'wanted', 'require', 'requires', 'required',
  'include', 'includes', 'including', 'add', 'adding', 'added', 'build', 'building',
  'create', 'creating', 'make', 'making', 'design', 'designing', 'develop',
  'developing', 'deliver', 'delivering', 'delivery', 'launch', 'launching',
  'use', 'using', 'support', 'supporting', 'allow', 'allowing', 'enable',
  'enabling', 'provide', 'providing', 'supply', 'supplying', 'handle',
  'handling', 'sell', 'selling', 'sold', 'expect', 'prefer', 'preferred', 'budget', 'pricing', 'price',
  'cost', 'timeline', 'deadline', 'target', 'scope', 'style', 'look', 'feel',
  'project', 'customers', 'customer', 'users', 'user', 'clients', 'client',
  'admin', 'admins', 'administrators', 'staff', 'members', 'students', 'tutors',
  'visitors', 'guests', 'buyers', 'sellers', 'instructors', 'feature', 'features',
  'integration', 'tracking', 'initial',
  // Polarity & uncertainty modifiers
  'no', 'not', 'never', 'none', 'skip', 'skipping', 'exclude', 'excluding',
  'omit', 'omitting', 'drop', 'dropping', 'remove', 'removing', 'avoid',
  'hold', 'off', 'table', 'maybe', 'perhaps', 'possibly', 'potentially',
  'probably', 'likely', 'unsure', 'undecided', 'unclear', 'decided',
  'confirmed', 'sure', 'certain', 'tbd', 'yet', 'still',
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

function extractUnmatchedFragments(clause, candidates, coveredIntervals = []) {
  const localIntervals = [
    ...candidates.map((c) => [c.start - clause.start, c.end - clause.start]),
    ...coveredIntervals,
  ];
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

const CRUD_VERB_TO_OP = Object.freeze({
  add: 'creation',
  create: 'creation',
  edit: 'editing',
  update: 'editing',
  modify: 'editing',
  delete: 'deletion',
  remove: 'deletion',
});

const OBJECT_LABEL_MAP = Object.freeze({
  product: { singular: 'product', label: 'Product' },
  products: { singular: 'product', label: 'Product' },
  item: { singular: 'item', label: 'Item' },
  items: { singular: 'item', label: 'Item' },
  booking: { singular: 'booking', label: 'Booking' },
  bookings: { singular: 'booking', label: 'Booking' },
  appointment: { singular: 'appointment', label: 'Appointment' },
  appointments: { singular: 'appointment', label: 'Appointment' },
  service: { singular: 'service', label: 'Service' },
  services: { singular: 'service', label: 'Service' },
  user: { singular: 'user', label: 'User' },
  users: { singular: 'user', label: 'User' },
});

function extractCoordinatedPatterns(clause, disclaimerRange) {
  const extra = [];
  const coveredIntervals = [];

  // 1. Coordinated or role-scoped CRUD actions:
  //    "Admin users should be able to add, edit and delete products" OR "Staff can delete products"
  const crudListRe =
    /\b(?:((?:admin(?:\s+users?|s|istrators?)?|staff(?:\s+members?)?|users?|managers?|customers?)\b[^.!?;,]{0,35}?\b(?:can|could|will|may|must|should\s+be\s+able\s+to)\s+)((?:add|create|edit|update|modify|delete|remove)(?:(?:\s*,\s*(?:add|create|edit|update|modify|delete|remove))*\s*,?\s*(?:and|or)\s+(?:add|create|edit|update|modify|delete|remove))?)|((?:add|create|edit|update|modify|delete|remove)(?:\s*,\s*(?:add|create|edit|update|modify|delete|remove))*\s*,?\s*(?:and|or)\s+(?:add|create|edit|update|modify|delete|remove)))\s+(products?|items?|bookings?|appointments?|services?|users?)\b/gi;
  crudListRe.lastIndex = 0;
  let m;
  while ((m = crudListRe.exec(clause.text)) !== null) {
    const actorText = m[1] ?? '';
    const verbListText = m[2] ?? m[3];
    const objectWord = m[4].toLowerCase();
    const objectInfo = OBJECT_LABEL_MAP[objectWord];
    if (!objectInfo) continue;

    // Skip single-verb "add products" inside "add products to a shopping cart" handled by shopping_cart rule
    if (!actorText && m[3] && clause.text.slice(m.index + m[0].length).match(/^\s+to\s+(?:a|an|the|their)?\s*(?:shopping\s+)?cart/i)) {
      continue;
    }

    const actor = /\badmin/i.test(actorText)
      ? 'admin'
      : /\bstaff/i.test(actorText)
        ? 'staff'
        : null;
    const listLocalOffset = m.index + actorText.length;
    const objStart = m.index + m[0].length - m[4].length;
    const objEnd = objStart + m[4].length;
    const singleVerbRe = /\b(?:add|create|edit|update|modify|delete|remove)\b/gi;
    const verbMatches = [];
    let vm;
    while ((vm = singleVerbRe.exec(verbListText)) !== null) {
      verbMatches.push({
        word: vm[0].toLowerCase(),
        start: listLocalOffset + vm.index,
        end: listLocalOffset + vm.index + vm[0].length,
      });
    }

    verbMatches.forEach((v, idx) => {
      const op = CRUD_VERB_TO_OP[v.word];
      if (!op) return;
      const isLast = idx === verbMatches.length - 1;
      const localStart = v.start;
      const localEnd = isLast ? objEnd : v.end;
      const evidence = clause.text.slice(localStart, localEnd);
      const field = `${objectInfo.singular}_${op}`;
      const value = `${objectInfo.label} ${titleCase(op)}`;
      const disposition = resolveDisposition(clause.text, localStart, localEnd, disclaimerRange);

      extra.push({
        field,
        category: 'feature',
        value,
        disposition,
        ...(disclaimerRange && localStart < disclaimerRange.start
          ? { selfContradictory: true }
          : {}),
        ...(actor ? { actor, polarity: 'allow', permissionTarget: field } : {}),
        evidence,
        start: clause.start + localStart,
        end: clause.start + localEnd,
        clauseId: clause.id,
        ruleId: `feature.${field}`,
      });
    });

    coveredIntervals.push([listLocalOffset, objEnd]);
  }

  // 2. Role-scoped capability prohibitions: "Staff ... cannot delete products"
  const roleDenyRe =
    /\b(staff(?:\s+members?)?|admin(?:\s+users?|s|istrators?)?|tutors?|instructors?)\b[^.!?;]{0,45}?\b((?:cannot|can't|may\s+not|must\s+not|should\s+not(?:\s+be\s+able\s+to)?|is\s+not\s+allowed\s+to|are\s+not\s+allowed\s+to|prohibited\s+from)\s+(add|create|edit|update|modify|delete|remove|change|manage)\s+(products?|items?|bookings?|appointments?|prices?|pricing|settings?))\b/gi;
  roleDenyRe.lastIndex = 0;
  while ((m = roleDenyRe.exec(clause.text)) !== null) {
    const actorRaw = m[1];
    const denyPhrase = m[2];
    const actionVerb = m[3].toLowerCase();
    const objWord = m[4].toLowerCase();

    const actor = /\badmin/i.test(actorRaw)
      ? 'admin'
      : /\bstaff/i.test(actorRaw)
        ? 'staff'
        : 'tutor';
    const op = CRUD_VERB_TO_OP[actionVerb] ?? actionVerb;
    const objInfo = OBJECT_LABEL_MAP[objWord] ?? {
      singular: objWord.replace(/s$/, ''),
      label: titleCase(objWord.replace(/s$/, '')),
    };
    const permissionTarget = `${objInfo.singular}_${op}`;

    const localStart = clause.text.indexOf(denyPhrase, m.index);
    const localEnd = localStart + denyPhrase.length;

    extra.push({
      field: 'role_permission_restriction',
      category: 'feature',
      value: `${titleCase(actor)} ${objInfo.label} ${titleCase(op)} Prohibition`,
      disposition: 'requested',
      actor,
      polarity: 'deny',
      permissionTarget,
      evidence: denyPhrase,
      start: clause.start + localStart,
      end: clause.start + localEnd,
      clauseId: clause.id,
      ruleId: 'feature.role_permission_restriction',
    });

    coveredIntervals.push([localStart, localEnd]);
  }

  // 3. Coordinated search/discovery criteria: "find tutors based on their subjects and locations"
  const discoveryRe =
    /\b((?:find|discover|search(?:\s+for)?|browse)\s+(tutors?|instructors?|teachers?|providers?|mentors?|coaches?))\s+(?:based\s+on|by|according\s+to)\s+(?:their\s+)?([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*(?:\s+(?:and|or)\s+[a-z0-9-]+)?)\b/gi;
  discoveryRe.lastIndex = 0;
  while ((m = discoveryRe.exec(clause.text)) !== null) {
    const actionPhrase = m[1];
    const entityWord = m[2].toLowerCase();
    const criteriaText = m[3];
    const singularEntity = entityWord.replace(/s$/, '');
    const actionStart = m.index;
    const actionEnd = actionStart + actionPhrase.length;
    const disposition = resolveDisposition(clause.text, actionStart, actionEnd, disclaimerRange);

    const discoveryField = `${singularEntity}_discovery`;
    extra.push({
      field: discoveryField,
      category: 'feature',
      value: `${titleCase(singularEntity)} Discovery`,
      disposition,
      evidence: actionPhrase,
      start: clause.start + actionStart,
      end: clause.start + actionEnd,
      clauseId: clause.id,
      ruleId: `feature.${discoveryField}`,
    });

    const criteriaBaseOffset = m.index + m[0].length - criteriaText.length;
    const facetTokenRe = /\b(subjects?|locations?|prices?|categor(?:y|ies)|skills?|ratings?|availability|experience|titles?)\b/gi;
    let fm;
    while ((fm = facetTokenRe.exec(criteriaText)) !== null) {
      const token = fm[1];
      const lower = token.toLowerCase();
      const facetBase = lower.startsWith('categor')
        ? 'category'
        : lower.startsWith('availability')
          ? 'availability'
          : lower.replace(/s$/, '');
      const facetField = `${facetBase}_search`;
      const fStart = criteriaBaseOffset + fm.index;
      const fEnd = fStart + token.length;

      extra.push({
        field: facetField,
        category: 'feature',
        value: `${titleCase(facetBase)}-Based Discovery`,
        disposition: resolveDisposition(clause.text, fStart, fEnd, disclaimerRange),
        evidence: token,
        start: clause.start + fStart,
        end: clause.start + fEnd,
        clauseId: clause.id,
        ruleId: `feature.${facetField}`,
      });
    }

    coveredIntervals.push([actionStart, m.index + m[0].length]);
  }

  return { extra, coveredIntervals };
}

function extractClauseCandidates(clause) {
  if (PROMPT_INJECTION_RE.test(clause.text)) {
    return [
      {
        field: 'prompt_instruction',
        category: 'uninterpreted',
        value: 'Unverified Client Directive',
        disposition: 'uncertain',
        isPromptInjection: true,
        evidence: clause.text,
        start: clause.start,
        end: clause.end,
        clauseId: clause.id,
        ruleId: 'security.prompt_injection',
      },
    ];
  }

  const disclaimerRange = findClauseDisclaimerRange(clause.text);
  const candidates = [];
  const coveredIntervals = [];

  const budgetScope = parseBudgetScopeClause(clause);
  candidates.push(...budgetScope.extra);
  coveredIntervals.push(...budgetScope.coveredIntervals);

  const exclusionList = parseExclusionListClause(clause);
  if (exclusionList) {
    candidates.push(...exclusionList.extra);
    coveredIntervals.push(...exclusionList.coveredIntervals);
  }

  const actorParsed = !exclusionList ? parseActorActionClause(clause) : null;
  if (actorParsed) {
    candidates.push(...actorParsed.extra);
    coveredIntervals.push(...actorParsed.coveredIntervals);
  }

  const coordinated = !exclusionList && !actorParsed
    ? extractCoordinatedPatterns(clause, disclaimerRange)
    : { extra: [], coveredIntervals: [] };
  candidates.push(...coordinated.extra);
  coveredIntervals.push(...coordinated.coveredIntervals);

  if (disclaimerRange) {
    coveredIntervals.push([disclaimerRange.start, disclaimerRange.end]);
  }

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

      // Skip static regex rules if the span is already owned by a semantic clause parser (exclusion list / actor action / budget scope).
      const localCovered = coveredIntervals.some(([cs, ce]) =>
        rangesOverlap(localStart, localEnd, cs, ce)
      );
      if (
        localCovered &&
        (exclusionList ||
          (actorParsed && rule.category === 'feature') ||
          budgetScope.coveredIntervals.some(([cs, ce]) => rangesOverlap(localStart, localEnd, cs, ce)))
      ) {
        continue;
      }

      // Skip matches completely absorbed inside a coordinated role-restriction span unless distinct non-feature rule
      const insideCoordinatedDeny = candidates.some(
        (existing) =>
          existing.ruleId === 'feature.role_permission_restriction' &&
          rangesOverlap(absStart, absEnd, existing.start, existing.end)
      );
      if (insideCoordinatedDeny && rule.category === 'feature') {
        continue;
      }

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
        if (rule.skipIfOverlapsField && existing.field === rule.skipIfOverlapsField) {
          return true;
        }
        if (
          Array.isArray(rule.skipIfOverlapsFields) &&
          rule.skipIfOverlapsFields.includes(existing.field)
        ) {
          return true;
        }
        return existing.category === rule.category && existing.field === rule.field;
      });

      if (overlapsSame) {
        continue;
      }

      const disposition = resolveDisposition(
        clause.text,
        localStart,
        localEnd,
        disclaimerRange
      );
      const actor =
        rule.category === 'feature' ? detectLocalActor(clause.text, localStart) : null;
      const milestoneType =
        rule.category === 'timeline'
          ? detectMilestoneType(clause.text, localStart, localEnd)
          : null;

      const formattedValue =
        rule.category === 'timeline' &&
        milestoneType &&
        milestoneType !== 'general' &&
        rule.ruleId !== 'timeline.unfinalized'
          ? `${titleCase(milestoneType)} Deadline: ${rule.formatValue(evidence)}`
          : rule.formatValue(evidence);

      candidates.push({
        field: rule.field,
        category: rule.category,
        value: formattedValue,
        disposition,
        ...(disclaimerRange && localStart < disclaimerRange.start
          ? { selfContradictory: true }
          : {}),
        ...(actor ? { actor } : {}),
        ...(milestoneType ? { milestoneType } : {}),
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
    candidates.push(
      ...extractUnmatchedFragments(clause, candidates, coveredIntervals)
    );
  }

  candidates.sort((a, b) => a.start - b.start || a.end - b.end);
  return candidates;
}

const SPECIFIC_PROJECT_CATEGORY = Object.freeze({
  'project_type.photography_portfolio': 'portfolio',
  'project_type.portfolio': 'portfolio',
  'project_type.business_website': 'business_website',
  'project_type.landing_page': 'business_website',
  'project_type.blog': 'business_website',
  'project_type.learning_management': 'learning_management',
  'project_type.project_management': 'project_management',
  'project_type.healthcare_website': 'healthcare_website',
  'project_type.food_delivery': 'food_delivery',
  'project_type.ecommerce': 'ecommerce',
  'project_type.marketplace': 'marketplace',
  'project_type.dashboard': 'dashboard',
  'project_type.mobile_app': 'mobile_app',
  'project_type.web_app': 'web_application',
  'project_type.portal': 'web_application',
  'project_type.booking_platform': 'booking_platform',
  'project_type.event_registration': 'booking_platform',
  'project_type.api_backend': 'api_backend',
});

/**
 * Resolve generic project mentions (e.g. "website", "site", "web platform")
 * across the entire request when a single explicit project category is
 * established anywhere in the message, avoiding false ambiguity or duplicate findings.
 *
 * @param {Array<object>} candidates
 * @returns {Array<object>}
 */
function resolveGenericProjectTypes(candidates) {
  const specificTypes = candidates.filter(
    (c) =>
      c.category === 'project_type' &&
      c.ruleId !== 'project_type.website' &&
      c.disposition !== 'explicitly_rejected'
  );

  if (specificTypes.length === 0) {
    return candidates;
  }

  const distinctCategories = new Set(
    specificTypes.map((c) => SPECIFIC_PROJECT_CATEGORY[c.ruleId] ?? c.ruleId)
  );

  // Do not force a single category onto generic mentions when multiple distinct project types exist.
  if (distinctCategories.size !== 1) {
    return candidates;
  }

  const genericMentions = candidates.filter(
    (c) =>
      c.ruleId === 'project_type.website' &&
      c.disposition !== 'explicitly_rejected'
  );

  if (genericMentions.length === 0) {
    return candidates;
  }

  const primary = specificTypes[0];
  const resolvedMentions = genericMentions.map((m) => ({
    evidence: m.evidence,
    start: m.start,
    end: m.end,
    clauseId: m.clauseId,
  }));

  const genericSet = new Set(genericMentions);

  return candidates
    .filter((c) => !genericSet.has(c))
    .map((c) => (c === primary ? { ...c, resolvedMentions } : c));
}

/**
 * Group repeated mentions of the same canonical purchase/order-placement capability
 * when they share the same disposition, preserving all exact evidence references.
 *
 * @param {Array<object>} candidates
 * @returns {Array<object>}
 */
function deduplicateCanonicalCapabilities(candidates) {
  const NON_DEDUPLICABLE_CATEGORIES = new Set(['uninterpreted']);
  const primaryByKey = new Map();
  const dropped = new Set();

  for (const candidate of candidates) {
    if (NON_DEDUPLICABLE_CATEGORIES.has(candidate.category)) {
      continue;
    }

    const key = [
      candidate.category,
      candidate.field,
      candidate.actor ?? 'global',
      candidate.milestoneType ?? 'general',
      candidate.disposition,
      Boolean(candidate.selfContradictory),
      String(candidate.value ?? '').toLowerCase(),
    ].join(':');

    if (!primaryByKey.has(key)) {
      primaryByKey.set(key, candidate);
      continue;
    }

    const primary = primaryByKey.get(key);
    if (!primary.evidenceReferences) {
      primary.evidenceReferences = [
        {
          evidence: primary.evidence,
          start: primary.start,
          end: primary.end,
          clauseId: primary.clauseId,
        },
      ];
    }

    const alreadyRecorded = primary.evidenceReferences.some(
      (ref) => ref.start === candidate.start && ref.end === candidate.end
    );
    if (!alreadyRecorded) {
      primary.evidenceReferences.push({
        evidence: candidate.evidence,
        start: candidate.start,
        end: candidate.end,
        clauseId: candidate.clauseId,
      });
    }
    dropped.add(candidate);
  }

  if (dropped.size === 0) {
    return candidates;
  }

  return candidates.filter((c) => !dropped.has(c));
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

  const resolvedProjectCandidates = resolveGenericProjectTypes(allCandidates);
  const deduplicatedCandidates = deduplicateCanonicalCapabilities(
    resolvedProjectCandidates
  );

  return deduplicatedCandidates.map((candidate, index) => ({
    id: `req-${String(index + 1).padStart(3, '0')}`,
    ...candidate,
  }));
}
