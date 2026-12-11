/**
 * Compositional clause-level semantic parser for brief-ready extraction.
 * Keeps actor-action-object relationships, coordinated verbs/objects,
 * coordinated exclusion lists, and budget responsibility clauses intact
 * while strictly preserving verbatim rawRequest character offsets.
 */

const ACTOR_DEFINITIONS = [
  { pattern: /^(?:the\s+)?admin(?:istrators?|\s+users?|\s+team|\s+members?)$/i, actor: 'admin', label: 'Administrator' },
  { pattern: /^(?:regular\s+)?team\s+members?$/i, actor: 'team_member', label: 'Team Member' },
  { pattern: /^staff(?:\s+members?)?$/i, actor: 'staff', label: 'Staff' },
  { pattern: /^students?|learners?$/i, actor: 'student', label: 'Student' },
  { pattern: /^teachers?|instructors?$/i, actor: 'teacher', label: 'Teacher' },
  { pattern: /^tutors?|mentors?|coaches?$/i, actor: 'tutor', label: 'Tutor' },
  { pattern: /^patients?$/i, actor: 'patient', label: 'Patient' },
  { pattern: /^delivery\s+partners?|drivers?|couriers?$/i, actor: 'delivery_partner', label: 'Delivery Partner' },
  { pattern: /^restaurant\s+owners?|restaurants?|merchants?$/i, actor: 'restaurant_owner', label: 'Restaurant Owner' },
  { pattern: /^(?:the\s+)?designers?$/i, actor: 'designer', label: 'Designer' },
  { pattern: /^customers?|buyers?|clients?$/i, actor: 'customer', label: 'Customer' },
  { pattern: /^visitors?|guests?$/i, actor: 'visitor', label: 'Visitor' },
  { pattern: /^attendees?|participants?$/i, actor: 'attendee', label: 'Attendee' },
  { pattern: /^dispatchers?$/i, actor: 'dispatcher', label: 'Dispatcher' },
  { pattern: /^users?|members?$/i, actor: 'user', label: 'User' },
];

const EXCLUDED_CANONICAL_MAP = [
  {
    regex: /^(?:online\s+pay(?:ment)?s?(?:\s+integration)?|internet\s+payments?)$/i,
    category: 'feature',
    field: 'online_payment',
    value: 'Online Payment',
    ruleId: 'feature.online_payment',
  },
  {
    regex: /^payment\s+gateways?$/i,
    category: 'feature',
    field: 'payment_gateway',
    value: 'Payment Gateway',
    ruleId: 'feature.payment_gateway',
  },
  {
    regex: /^cash[- ]on[- ]delivery$/i,
    category: 'payment',
    field: 'payment_method',
    value: 'Cash on Delivery',
    ruleId: 'payment.method',
  },
  {
    regex: /^blog(?:\s+section)?$/i,
    category: 'feature',
    field: 'blog',
    value: 'Blog',
    ruleId: 'feature.blog',
  },
  {
    regex: /^newsletter(?:\s+signup)?$/i,
    category: 'feature',
    field: 'newsletter',
    value: 'Newsletter',
    ruleId: 'feature.newsletter',
  },
  {
    regex: /^(?:customer\s+|user\s+)?(?:log[- ]?in(?:\s+system)?|sign[- ]?in|authentication)$/i,
    category: 'feature',
    field: 'user_authentication',
    value: 'User Authentication',
    ruleId: 'feature.user_authentication',
  },
  {
    regex: /^social(?:\s+media)?\s+(?:log[- ]?in|sign[- ]?in|authentication)$/i,
    category: 'feature',
    field: 'social_login',
    value: 'Social Media Login',
    ruleId: 'feature.social_login',
  },
  {
    regex: /^(?:customer\s+|user\s+)?registration(?:\s+system)?$/i,
    category: 'feature',
    field: 'account_creation',
    value: 'Account Creation / Registration',
    ruleId: 'feature.account_creation',
  },
  {
    regex: /^subscription(?:\s+system|\s+plans?|\s+billing)?$/i,
    category: 'feature',
    field: 'subscriptions',
    value: 'Subscription System',
    ruleId: 'feature.subscriptions',
  },
  {
    regex: /^(?:in[- ]?app\s+chat|live\s+chat)$/i,
    category: 'feature',
    field: 'in_app_chat',
    value: 'In-App Chat',
    ruleId: 'feature.in_app_chat',
  },
  {
    regex: /^video\s+(?:calls?|calling)$/i,
    category: 'feature',
    field: 'video_calls',
    value: 'Video Calling',
    ruleId: 'feature.video_calls',
  },
  {
    regex: /^contact\s+form$/i,
    category: 'feature',
    field: 'contact_form',
    value: 'Contact / Enquiry Form',
    ruleId: 'feature.contact_form',
  },
  {
    regex: /^search(?:\s+(?:for|by)\s+.+)?$/i,
    category: 'feature',
    field: 'search',
    value: 'Search',
    ruleId: 'feature.search',
  },
  {
    regex: /^mobile\s+app(?:lication)?$/i,
    category: 'project_type',
    field: 'project_type',
    value: 'Mobile Application',
    ruleId: 'project_type.mobile_app',
  },
];

const VP_CANONICAL_RULES = [
  { regex: /^create\s+(?:an?\s+)?(?:user\s+)?accounts?$|^register$/i, field: 'account_creation', value: 'Account Creation / Registration', omitActor: true },
  { regex: /^log[- ]?in$/i, field: 'user_authentication', value: 'User Authentication', omitActor: true },
  { regex: /^(?:submit|send)\s+enquir(?:y|ies)\s+without\s+(?:creating\s+)?(?:an?\s+)?accounts?$/i, field: 'guest_enquiries', value: 'Guest Enquiries' },
  { regex: /^record\s+workouts?$/i, field: 'workout_tracking', value: 'Workout Recording' },
  { regex: /^track\s+daily\s+activit(?:y|ies)$/i, field: 'activity_tracking', value: 'Daily Activity Tracking' },
  { regex: /^weight$/i, field: 'weight_tracking', value: 'Weight Tracking' },
  { regex: /^view\s+progress\s+(?:charts?|graphs?)$/i, field: 'progress_charts', value: 'Progress Charts' },
  { regex: /^receive\s+weekly\s+(?:reports?|summaries)$/i, field: 'weekly_reports', value: 'Weekly Reports' },
  { regex: /^workout\s+reminders?$/i, field: 'workout_reminders', value: 'Workout Reminders' },
  { regex: /^push\s+notifications?$/i, field: 'notifications', value: 'Push Notifications' },
  { regex: /^enrol(?:l)?\s+in\s+courses?$/i, field: 'course_enrolment', value: 'Course Enrolment' },
  { regex: /^watch\s+recorded\s+lessons?$/i, field: 'recorded_lessons', value: 'Recorded Lesson Playback' },
  { regex: /^download\s+study\s+materials?$/i, field: 'study_materials', value: 'Study Material Downloads' },
  { regex: /^take\s+online\s+quizzes?$/i, field: 'online_quizzes', value: 'Online Quizzes' },
  { regex: /^upload\s+lessons?$/i, field: 'lesson_upload', value: 'Lesson Upload' },
  { regex: /^monitor\s+student\s+progress$/i, field: 'progress_tracking', value: 'Student Progress Tracking' },
  { regex: /^create\s+tasks?$/i, field: 'task_creation', value: 'Task Creation' },
  { regex: /^assign\s+(?:them|tasks?)\s+to\s+colleagues?$/i, field: 'task_assignment', value: 'Task Assignment' },
  { regex: /^set\s+due\s+dates?$/i, field: 'due_dates', value: 'Due Dates' },
  { regex: /^add\s+comments?$/i, field: 'comments', value: 'Comments' },
  { regex: /^manage\s+user\s+accounts?$/i, field: 'user_account_management', value: 'User Account Management', target: 'user_account_management' },
  { regex: /^delete\s+projects?$/i, field: 'project_deletion', value: 'Project Deletion', target: 'project_deletion' },
  { regex: /^invite\s+(?:new\s+)?users?$/i, field: 'user_invitation', value: 'User Invitation', target: 'user_invitation' },
  { regex: /^add\s+(?:products?|items?)\s+to\s+(?:the\s+|a\s+|an\s+|their\s+)?(?:shopping\s+)?cart$/i, field: 'shopping_cart', value: 'Shopping Cart', omitActor: true },
  { regex: /^(?:(?:shop\s+and\s+)?(?:purchase|buy)(?:\s+(?:products?|items?|goods|them|online))*|(?:place|complete|submit)\s+(?:an?\s+)?orders?(?:\s+online)?)$/i, field: 'purchase_order_placement', value: 'Purchase / Order Placement', omitActor: true },
  { regex: /^search(?:\s+(?:for|by)\s+.+)?$/i, field: 'search', value: 'Search', omitActor: true },
  { regex: /^explore\s+(?:the\s+)?(?:product\s+catalog(?:ue)?|products?|catalog(?:ue)?)$/i, field: 'product_browsing', value: 'Product Browsing', omitActor: true },
  { regex: /^browse\s+(?:(?:available\s+|our\s+)?(?:products?|items?|goods|books?)(?:\s+by\s+[a-z0-9-]+|\s+in\s+the\s+store)?|the\s+store)$|^view\s+(?:available\s+)?(?:products?|items?)$|^view\s+(?:product|item)\s+details$/i, field: 'product_browsing', value: 'Product Browsing', omitActor: true },
  { regex: /^use\s+filtering$/i, field: 'filtering', value: 'Filtering & Sorting', omitActor: true },
  { regex: /^follow\s+staff\s+roles?\s+and\s+permissions?$/i, field: 'roles_permissions', value: 'Roles & Permissions' },
  { regex: /^add\s+(?:products?|items?)\s+to\s+(?:a\s+|their\s+|the\s+)?wishlist$/i, field: 'wishlist', value: 'Wishlist' },
  { regex: /^enter\s+custom\s+text\s+for\s+personalized\s+products?$/i, field: 'product_personalization', value: 'Custom Product Personalization' },
  { regex: /^manage\s+stock$/i, field: 'inventory_management', value: 'Inventory Management' },
  { regex: /^process\s+orders?$/i, field: 'order_management', value: 'Order Processing & Management' },
  { regex: /^update\s+stock\s+quantit(?:y|ies)$/i, field: 'stock_updates', value: 'Stock Quantity Updates' },
  { regex: /^view\s+doctors?\s+by\s+department$/i, field: 'doctor_directory', value: 'Doctor Directory by Department' },
  { regex: /^request\s+appointments?\s+through\s+(?:a\s+)?form$/i, field: 'appointment_requests', value: 'Appointment Request Form' },
  { regex: /^download\s+medical\s+reports?$/i, field: 'medical_reports', value: 'Medical Report Downloads' },
  { regex: /^receive\s+assigned\s+orders?$/i, field: 'assigned_orders', value: 'Assigned Order Reception' },
  { regex: /^update\s+delivery\s+status$/i, field: 'delivery_status_updates', value: 'Delivery Status Updates' },
  { regex: /^create\s+profiles?$/i, field: 'profile_creation', value: 'Tutor Profile Creation' },
  { regex: /^set\s+availability$/i, field: 'availability_scheduling', value: 'Availability Scheduling' },
  { regex: /^verify\s+tutor\s+profiles?$/i, field: 'tutor_verification', value: 'Tutor Profile Verification' },
  { regex: /^manage\s+reported\s+profiles?$/i, field: 'reported_profile_management', value: 'Reported Profile Management' },
  { regex: /^select\s+(?:a\s+)?services?$/i, field: 'service_selection', value: 'Service Selection' },
  { regex: /^see\s+available\s+time\s+slots?$/i, field: 'time_slots', value: 'Available Time Slots' },
  { regex: /^book\s+appointments?$/i, field: 'booking', value: 'Booking & Scheduling' },
  { regex: /^find\s+tutors?$/i, field: 'tutor_discovery', value: 'Tutor Discovery' },
  { regex: /^view\s+tutor\s+profiles?$/i, field: 'user_profiles', value: 'Tutor Profiles' },
  { regex: /^send\s+teaching\s+enquir(?:y|ies)$/i, field: 'enquiries', value: 'Teaching Enquiries' },
  { regex: /^(?:view\s+and\s+)?manage\s+(?:all\s+)?(?:appointments?|bookings?)$/i, field: 'staff_booking_management', value: 'Staff Booking Management' },
  { regex: /^block\s+(?:out\s+)?unavailable\s+slots?$/i, field: 'slot_blocking', value: 'Unavailable-Slot Blocking' },
];

const CRUD_VERB_TO_OP = {
  add: { op: 'creation', label: 'Creation' },
  create: { op: 'creation', label: 'Creation' },
  edit: { op: 'editing', label: 'Editing' },
  update: { op: 'editing', label: 'Editing' },
  modify: { op: 'editing', label: 'Editing' },
  delete: { op: 'deletion', label: 'Deletion' },
  remove: { op: 'removal', label: 'Removal' },
};

const COORDINATED_LEADING_VERBS_RE =
  /^(?:enrol(?:l)?|watch|download|take|upload|monitor|create|assign|set|add|edit|update|delete|remove|invite|manage|browse|search|filter|enter|process|view|request|receive|verify|find|send|select|book|block|log|pay|purchase|buy|place|complete|submit|explore|follow|register|export|import|share|publish|configure|customize|track|schedule|record|use)\b/i;

function titleCase(text) {
  return String(text ?? '').replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function toFieldSlug(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function resolveActorInfo(actorText) {
  const cleaned = actorText.trim();
  for (const def of ACTOR_DEFINITIONS) {
    if (def.pattern.test(cleaned)) {
      return { actor: def.actor, label: def.label };
    }
  }
  return null;
}

function trimSpan(text, rawStart, rawEnd) {
  let start = rawStart;
  let end = rawEnd;
  while (start < end && /[\s.,;:!?]/.test(text[start])) start += 1;
  while (end > start && /[\s.,;:!?]/.test(text[end - 1])) end -= 1;
  return [start, end];
}

function splitTopLevelItems(text, baseOffset) {
  const results = [];
  const delimRe = /,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+/gi;
  let lastIdx = 0;
  let match;
  while ((match = delimRe.exec(text)) !== null) {
    const [s, e] = trimSpan(text, lastIdx, match.index);
    if (e > s) {
      results.push({ text: text.slice(s, e), start: baseOffset + s, end: baseOffset + e });
    }
    lastIdx = match.index + match[0].length;
  }
  const [s, e] = trimSpan(text, lastIdx, text.length);
  if (e > s) {
    results.push({ text: text.slice(s, e), start: baseOffset + s, end: baseOffset + e });
  }
  return results;
}

function canonicalizeExcludedNP(rawItem, start, end, clause) {
  let localOffset = 0;
  const detMatch = rawItem.match(/^(?:a|an|the)\s+/i);
  if (detMatch) {
    localOffset = detMatch[0].length;
  }
  const cleanText = rawItem.slice(localOffset).trim();
  const absStart = clause.start + start + localOffset;
  const absEnd = absStart + cleanText.length;

  for (const rule of EXCLUDED_CANONICAL_MAP) {
    if (rule.regex.test(cleanText)) {
      return {
        field: rule.field,
        category: rule.category,
        value: rule.value,
        disposition: 'explicitly_rejected',
        evidence: cleanText,
        start: absStart,
        end: absEnd,
        clauseId: clause.id,
        ruleId: rule.ruleId,
      };
    }
  }

  const slug = toFieldSlug(cleanText) || 'excluded_feature';
  return {
    field: slug,
    category: 'feature',
    value: titleCase(cleanText),
    disposition: 'explicitly_rejected',
    evidence: cleanText,
    start: absStart,
    end: absEnd,
    clauseId: clause.id,
    ruleId: `feature.${slug}`,
  };
}

/**
 * Parse budget inclusion/exclusion responsibility & charge disclaimers before
 * feature rejection rules misclassify e.g. "Payment gateway charges excluded"
 * or "excluding ongoing maintenance" or "including domain registration".
 */
export function parseBudgetScopeClause(clause) {
  const text = clause.text;
  const findings = [];
  const coveredIntervals = [];

  // 1. "Payment gateway charges excluded." / "Gateway fees are excluded"
  const chargesRe =
    /\b(?:(?:payment\s+gateway|transaction|processing)\s+(?:charges|fees)|charges|fees)\s+(?:are\s+)?(?:excluded|not\s+included)\b/gi;
  let m;
  while ((m = chargesRe.exec(text)) !== null) {
    const [s, e] = trimSpan(text, m.index, m.index + m[0].length);
    findings.push({
      field: 'budget_exclusion',
      category: 'budget',
      value: 'Excluded from Budget: Payment Gateway / Processing Charges',
      disposition: 'requested',
      evidence: text.slice(s, e),
      start: clause.start + s,
      end: clause.start + e,
      clauseId: clause.id,
      ruleId: 'budget.charges_excluded',
    });
    coveredIntervals.push([s, e]);
  }

  // 2. "including development and initial hosting", "including domain registration", "excluding hosting", "excluding ongoing maintenance"
  const scopePrepRe =
    /\b(including|includes?|excluding|not\s+including)\s+((?:development(?:\s+and\s+initial\s+hosting)?|domain(?:\s+registration)?|initial\s+hosting|ongoing\s+maintenance|maintenance|hosting)(?:\s+(?:and|or)\s+(?:initial\s+hosting|hosting|ongoing\s+maintenance|maintenance|domain(?:\s+registration)?))*)/gi;
  while ((m = scopePrepRe.exec(text)) !== null) {
    const prep = m[1].toLowerCase();
    const body = m[2];
    const [s, e] = trimSpan(text, m.index, m.index + m[0].length);
    const isExcluded = prep.startsWith('exclud') || prep.startsWith('not ');
    const evidence = text.slice(s, e);
    const bodyTitle = titleCase(body.trim());

    findings.push({
      field: isExcluded ? 'budget_scope_exclusion' : 'budget_scope_inclusion',
      category: 'responsibility',
      value: isExcluded
        ? `Excluded from Budget: ${bodyTitle}`
        : `Included in Budget: ${bodyTitle}`,
      disposition: 'requested',
      evidence,
      start: clause.start + s,
      end: clause.start + e,
      clauseId: clause.id,
      ruleId: isExcluded
        ? 'responsibility.budget_exclusion'
        : 'responsibility.budget_inclusion',
    });
    coveredIntervals.push([s, e]);
  }

  return { extra: findings, coveredIntervals };
}

/**
 * Parse explicit coordinated exclusion statements:
 * e.g. "We do not need online payments, live consultations or ambulance booking."
 */
export function parseExclusionListClause(clause) {
  const text = clause.text;
  const exclusionRe =
    /^\s*(?:we|i|our\s+team|the\s+client)\s+(?:do\s+not|don't|does\s+not|doesn't|did\s+not|didn't)\s+(?:need|want|require|include)\s+([^.!?;]+?)[.!?;]?\s*$/i;
  const match = text.match(exclusionRe);
  if (!match) {
    return null;
  }

  const body = match[1];
  const bodyStart = text.indexOf(body);
  // Defer single-item nuanced project/revision clauses handled by explicit rules if needed? No, canonicalizes them too!
  const items = splitTopLevelItems(body, bodyStart);
  if (items.length === 0) {
    return null;
  }

  const extra = items.map((item) =>
    canonicalizeExcludedNP(item.text, item.start, item.end, clause)
  );
  return {
    extra,
    coveredIntervals: [[0, text.length]],
  };
}

function normalizeGenericVP(vpText) {
  const trimmed = vpText.trim();
  for (const rule of VP_CANONICAL_RULES) {
    if (rule.regex.test(trimmed)) {
      return rule;
    }
  }

  // Fallback compositional normalization: "<verb> <object>" -> clean noun phrase
  const words = trimmed.split(/\s+/);
  const verb = words[0]?.toLowerCase() ?? '';
  const rest = words.slice(1).join(' ');
  const slug = toFieldSlug(trimmed) || 'feature_capability';
  if (verb === 'manage' && rest) {
    return {
      field: slug,
      value: `${titleCase(rest)} Management`,
      target: slug,
    };
  }
  return {
    field: slug,
    value: titleCase(trimmed),
    target: slug,
  };
}

function splitCoordinatedVPs(body, baseOffset) {
  // Split at commas or ` and ` / ` or ` ONLY when:
  // 1. followed by a recognized leading action verb, AND
  // 2. the left side isn't solely bare single-word CRUD verbs sharing a trailing object (e.g. "add, edit and remove portfolio projects")
  const results = [];
  const sepRe = /,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+/gi;
  let lastStart = 0;
  let m;
  while ((m = sepRe.exec(body)) !== null) {
    const afterOffset = m.index + m[0].length;
    const remainder = body.slice(afterOffset).trimStart();
    if (!COORDINATED_LEADING_VERBS_RE.test(remainder)) {
      continue;
    }
    const leftSlice = body.slice(lastStart, m.index).trim();
    const CRUD_BARE_LIST_RE =
      /^(?:add|create|edit|update|modify|delete|remove|shop)(?:\s*,\s*(?:add|create|edit|update|modify|delete|remove))*$/i;
    if (CRUD_BARE_LIST_RE.test(leftSlice)) {
      continue;
    }
    const [s, e] = trimSpan(body, lastStart, m.index);
    if (e > s) {
      results.push({ text: body.slice(s, e), start: baseOffset + s, end: baseOffset + e });
    }
    lastStart = afterOffset;
  }
  const [s, e] = trimSpan(body, lastStart, body.length);
  if (e > s) {
    results.push({ text: body.slice(s, e), start: baseOffset + s, end: baseOffset + e });
  }
  return results;
}

function expandSubActionVP(vp, actorInfo, polarity, clause, evidenceSpanText, evidenceStart, evidenceEnd) {
  const vpText = vp.text.trim();
  const items = [];

  // 1. Shared-verb CRUD list: "add, edit and remove portfolio projects" / "add and edit products"
  const sharedCrudMatch = vpText.match(
    /^((?:add|create|edit|update|modify|delete|remove)(?:\s*,\s*(?:add|create|edit|update|modify|delete|remove))*\s*,?\s*(?:and|or)\s+(?:add|create|edit|update|modify|delete|remove))\s+(.+)$/i
  );
  if (sharedCrudMatch) {
    const verbTokens = sharedCrudMatch[1].match(/\b(?:add|create|edit|update|modify|delete|remove)\b/gi) ?? [];
    const objRaw = sharedCrudMatch[2].trim();
    const singularObj = objRaw.replace(/\s+$/, '').replace(/s$/i, '');
    const objSlug = toFieldSlug(singularObj);
    const objLabel = titleCase(singularObj);

    for (const v of verbTokens) {
      const opInfo = CRUD_VERB_TO_OP[v.toLowerCase()];
      if (!opInfo) continue;
      const field = `${objSlug}_${opInfo.op}`;
      items.push({
        field,
        category: 'feature',
        value: `${objLabel} ${opInfo.label}`,
        disposition: 'requested',
        actor: actorInfo.actor,
        polarity,
        permissionTarget: field,
        evidence: evidenceSpanText,
        start: evidenceStart,
        end: evidenceEnd,
        clauseId: clause.id,
        ruleId: `feature.${field}`,
      });
    }
    return items;
  }

  // 2. Shared-verb distributed objects: "manage menus, prices and availability" OR "receive weekly reports, workout reminders, and push notifications"
  const distVerbMatch = vpText.match(/^(manage|receive)\s+(.+)$/i);
  if (distVerbMatch && (/,|\band\b|\bor\b/i.test(distVerbMatch[2]))) {
    const verbLower = distVerbMatch[1].toLowerCase();
    const objs = splitTopLevelItems(distVerbMatch[2], 0);
    if (objs.length > 1) {
      for (const obj of objs) {
        const cleanObj = obj.text.trim();
        if (verbLower === 'manage') {
          const objLabel = titleCase(cleanObj);
          const field = `${toFieldSlug(cleanObj)}_management`;
          items.push({
            field,
            category: 'feature',
            value: `${objLabel} Management`,
            disposition: 'requested',
            actor: actorInfo.actor,
            polarity,
            permissionTarget: field,
            evidence: vpText,
            start: clause.start + vp.start,
            end: clause.start + vp.end,
            clauseId: clause.id,
            ruleId: `feature.${field}`,
          });
        } else {
          const normObj = normalizeGenericVP(cleanObj);
          items.push({
            field: normObj.field,
            category: 'feature',
            value: normObj.value,
            disposition: 'requested',
            actor: actorInfo.actor,
            polarity,
            evidence: cleanObj,
            start: clause.start + vp.start + distVerbMatch[1].length + 1 + (obj.start),
            end: clause.start + vp.start + distVerbMatch[1].length + 1 + (obj.end),
            clauseId: clause.id,
            ruleId: `feature.${normObj.field}`,
          });
        }
      }
      return items;
    }
  }

  // 3. Coordinated filter facets: "filter by size and colour"
  const filterMatch = vpText.match(/^filter(?:\s+products?)?\s+by\s+(.+)$/i);
  if (filterMatch && (/,|\band\b|\bor\b/i.test(filterMatch[1]))) {
    const facets = splitTopLevelItems(filterMatch[1], 0);
    if (facets.length > 1) {
      for (const facet of facets) {
        const cleanFacet = facet.text.trim();
        const slug = toFieldSlug(cleanFacet);
        items.push({
          field: `${slug}_filtering`,
          category: 'feature',
          value: `${titleCase(cleanFacet)} Filtering`,
          disposition: 'requested',
          actor: actorInfo.actor,
          polarity,
          evidence: vpText,
          start: clause.start + vp.start,
          end: clause.start + vp.end,
          clauseId: clause.id,
          ruleId: `feature.${slug}_filtering`,
        });
      }
      return items;
    }
  }

  // 3b. Coordinated daily activity + weight phrase: "track daily activity and weight"
  if (/^track\s+daily\s+activit(?:y|ies)\s+and\s+weight$/i.test(vpText)) {
    return [
      {
        field: 'activity_tracking',
        category: 'feature',
        value: 'Daily Activity Tracking',
        disposition: 'requested',
        actor: actorInfo.actor,
        polarity,
        evidence: vpText,
        start: clause.start + vp.start,
        end: clause.start + vp.end,
        clauseId: clause.id,
        ruleId: 'feature.activity_tracking',
      },
      {
        field: 'weight_tracking',
        category: 'feature',
        value: 'Weight Tracking',
        disposition: 'requested',
        actor: actorInfo.actor,
        polarity,
        evidence: vpText,
        start: clause.start + vp.start,
        end: clause.start + vp.end,
        clauseId: clause.id,
        ruleId: 'feature.weight_tracking',
      },
    ];
  }

  // 4. Single / canonicalized VP
  const norm = normalizeGenericVP(vpText);
  const PRIVILEGED_ROLES = new Set([
    'admin',
    'staff',
    'team_member',
    'tutor',
    'restaurant_owner',
    'delivery_partner',
    'designer',
  ]);
  const effectiveActor =
    norm.omitActor && !PRIVILEGED_ROLES.has(actorInfo.actor) ? null : actorInfo.actor;

  if (polarity === 'deny') {
    const EXPLICIT_EXCLUSION_TARGET_RE = /^(?:account_creation|user_authentication|social_login|subscriptions|blog|newsletter|purchase_order_placement|shopping_cart|online_payment|contact_form|search|filtering)$/i;
    const isActorRoleProhibition =
      PRIVILEGED_ROLES.has(actorInfo.actor) ||
      (!norm.omitActor &&
        !EXPLICIT_EXCLUSION_TARGET_RE.test(norm.field) &&
        /\b(?:must\s+not|cannot|can't|may\s+not|not\s+(?:be\s+)?allowed\s+to|prohibited\s+from|without\b)\b/i.test(
          evidenceSpanText
        ));

    if (!isActorRoleProhibition) {
      return [
        {
          field: norm.field,
          category: 'feature',
          value: norm.value,
          disposition: 'explicitly_rejected',
          evidence: textLengthGuard(vpText) ? vpText : evidenceSpanText,
          start: textLengthGuard(vpText) ? clause.start + vp.start : evidenceStart,
          end: textLengthGuard(vpText) ? clause.start + vp.end : evidenceEnd,
          clauseId: clause.id,
          ruleId: `feature.${norm.field}`,
        },
      ];
    }

    const target = norm.target ?? norm.field;
    const cleanActorPlural = `${actorInfo.label}${actorInfo.label.endsWith('s') || /^staff$/i.test(actorInfo.label) ? '' : 's'}`;
    const cleanActionText = vpText.trim();
    return [
      {
        field: 'role_permission_restriction',
        category: 'feature',
        value: `${cleanActorPlural} cannot ${cleanActionText}`,
        disposition: 'requested',
        actor: actorInfo.actor,
        polarity: 'deny',
        allowed: false,
        permissionEffect: 'restricted',
        permissionTarget: target,
        evidence: evidenceSpanText,
        start: evidenceStart,
        end: evidenceEnd,
        clauseId: clause.id,
        ruleId: 'feature.role_permission_restriction',
      },
    ];
  }

  // Use complete contextual evidence if coordinator had "pay via..." etc., otherwise VP span or clause span
  return [
    {
      field: norm.field,
      category: 'feature',
      value: norm.value,
      disposition: 'requested',
      ...(effectiveActor ? { actor: effectiveActor } : {}),
      polarity: 'allow',
      ...(norm.target ? { permissionTarget: norm.target } : {}),
      evidence: textLengthGuard(vpText) ? vpText : evidenceSpanText,
      start: textLengthGuard(vpText) ? clause.start + vp.start : evidenceStart,
      end: textLengthGuard(vpText) ? clause.start + vp.end : evidenceEnd,
      clauseId: clause.id,
      ruleId: `feature.${norm.field}`,
    },
  ];
}

function textLengthGuard(vpText) {
  return vpText.trim().split(/\s+/).length >= 2;
}

/**
 * Parse general `<Only?> <Actor> <Modal/Prohibition (+Container)> <Coordinated Action VPs>` clauses.
 */
export function parseActorActionClause(clause) {
  const text = clause.text;
  // Ignore prompt injections, conditional/deferred standalone clauses, payment-only sentences, or relative-only lines
  if (
    /\b(?:ignore\s+all\s+previous|mark\s+everything\s+confirmed|even\s+though\s+i\s+haven't\s+requested)\b/i.test(text) ||
    /^\s*(?:maybe|perhaps|possibly)\b/i.test(text) ||
    /\b(?:in\s+(?:a|the)\s+future|future\s+phase|future\s+version|later\b|next\s+year|unless)\b/i.test(text) ||
    /\b(?:pay\s+(?:via|with|using|online|directly)|(?:purchase|buy|pay)\b[^.!?]*\b(?:using|with|via)\s+(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle|cash\s+on\s+delivery)|based\s+on\s+their)\b/i.test(text)
  ) {
    return null;
  }

  // Handle intra-clause contrast like:
  // - "Staff can update stock quantities, but cannot delete products."
  // - "Customers can request cancellation, but they must not be allowed to cancel confirmed appointments without dispatcher approval."
  const contrastMatch = text.match(
    /,?\s+\bbut\s+(?=(?:(?:they|customers?|users?|staff(?:\s+members?)?|students?|attendees?|visitors?|employees?|instructors?|doctors?|patients?|members?)\s+)?(?:cannot|can't|may\s+not|must\s+not(?:\s+be\s+allowed\s+to)?|should\s+not(?:\s+be\s+allowed\s+to)?|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to|not\s+allowed))/i
  );
  if (contrastMatch) {
    const leftText = text.slice(0, contrastMatch.index);
    const rawRightStart = contrastMatch.index + contrastMatch[0].length;
    const rawRightText = text.slice(rawRightStart);
    const subjectLeadMatch = rawRightText.match(
      /^(they|customers?|users?|staff(?:\s+members?)?|students?|attendees?|visitors?|employees?|instructors?|doctors?|patients?|members?)\s+/i
    );
    const subjectLeadLen = subjectLeadMatch ? subjectLeadMatch[0].length : 0;
    const rightText = subjectLeadMatch ? rawRightText.slice(subjectLeadLen) : rawRightText;
    const leftParsed = parseSingleActorSegment(
      { ...clause, text: leftText },
      leftText
    );
    if (leftParsed) {
      const actorMatch = leftText.match(/^(?:only\s+)?([A-Za-z][A-Za-z\s]{1,35}?)\s+(?:can|could|should|must|will|may)\b/i);
      const rightActorWord =
        subjectLeadMatch && !/^they$/i.test(subjectLeadMatch[1])
          ? subjectLeadMatch[1]
          : actorMatch?.[1] ?? '';
      const syntheticRightClause = {
        id: clause.id,
        text: rawRightText,
        start: clause.start + rawRightStart,
      };
      const actorInfo = rightActorWord ? resolveActorInfo(rightActorWord) : null;
      const negModalMatch = rightText.match(
        /^(must\s+not(?:\s+be\s+allowed\s+to)?|cannot|can't|may\s+not|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to|should\s+not(?:\s+be\s+allowed\s+to)?|not\s+allowed\s+to)\s+(.+)$/i
      );
      if (actorInfo && negModalMatch) {
        const cleanRightAction = negModalMatch[2].replace(/[.!?]\s*$/, '');
        const modalLen = rightText.indexOf(negModalMatch[2]);
        const denyParsed = parseSingleModalBody(
          syntheticRightClause,
          actorInfo,
          'deny',
          cleanRightAction,
          subjectLeadLen + modalLen
        );
        if (denyParsed.length > 0) {
          return {
            extra: [...leftParsed.extra, ...denyParsed],
            coveredIntervals: [[0, text.length]],
          };
        }
      }
    }
  }

  return parseSingleActorSegment(clause, text);
}

function parseSingleModalBody(clauseSlice, actorInfo, polarity, actionBody, bodyOffset, containerInfo = null) {
  const results = [];
  const clauseText = clauseSlice.text;
  const fullClauseEvidence = clauseText.trim();
  const fullEvidenceStart = clauseSlice.start + clauseText.indexOf(fullClauseEvidence);
  const fullEvidenceEnd = fullEvidenceStart + fullClauseEvidence.length;

  if (containerInfo) {
    const slug = toFieldSlug(containerInfo.label);
    results.push({
      field: slug,
      category: 'feature',
      value: titleCase(containerInfo.label),
      disposition: 'requested',
      actor: actorInfo.actor,
      polarity: 'allow',
      evidence: containerInfo.label,
      start: clauseSlice.start + containerInfo.start,
      end: clauseSlice.start + containerInfo.end,
      clauseId: clauseSlice.id,
      ruleId: `feature.${slug}`,
    });
  }

  const vps = splitCoordinatedVPs(actionBody, bodyOffset);
  for (const vp of vps) {
    results.push(
      ...expandSubActionVP(
        vp,
        actorInfo,
        polarity,
        clauseSlice,
        fullClauseEvidence,
        fullEvidenceStart,
        fullEvidenceEnd
      )
    );
  }
  return results;
}

function parseSingleActorSegment(clause, text) {
  const actorModalRe =
    /^\s*(?:(Only)\s+)?([A-Za-z][A-Za-z\s]{1,35}?)\s+(must\s+not\s+be\s+allowed\s+to|cannot|can't|may\s+not|should\s+not\s+be\s+allowed\s+to|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to|should\s+have\s+(?:a|an|the)\s+([^.!?;,]{2,40}?)\s+to|should\s+be\s+able\s+to|must\s+be\s+able\s+to|will\s+be\s+able\s+to|needs?\s+to|can|could)\s+([^.!?;]+?)[.!?;]?\s*$/i;
  const match = text.match(actorModalRe);
  if (!match) {
    return null;
  }

  const actorRaw = match[2];
  const actorInfo = resolveActorInfo(actorRaw);
  if (!actorInfo) {
    return null;
  }

  const modal = match[3];
  const containerPhrase = match[4] ?? null;
  const actionBody = match[5];

  // Skip clauses that look like explicit retraction ("Actually, ...") or wishlist/unfinalized
  if (/\b(?:don't\s+want|do\s+not\s+want|unless|however)\b/i.test(actionBody)) {
    return null;
  }

  const isNegative = /\b(?:not|cannot|can't)\b/i.test(modal);
  const polarity = isNegative ? 'deny' : 'allow';
  const bodyOffset = text.lastIndexOf(actionBody);
  const containerInfo = containerPhrase
    ? {
        label: containerPhrase.trim(),
        start: text.indexOf(containerPhrase),
        end: text.indexOf(containerPhrase) + containerPhrase.length,
      }
    : null;

  const extra = parseSingleModalBody(clause, actorInfo, polarity, actionBody, bodyOffset, containerInfo);
  if (extra.length === 0) {
    return null;
  }

  return {
    extra,
    coveredIntervals: [[0, text.length]],
  };
}
