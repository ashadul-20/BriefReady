const HOSTING_TECH_RE = /^(?:Vercel|Netlify|Cloudflare|AWS|Docker|WordPress|Webflow|Squarespace|Wix|Shopify)$/i;
const PAYMENT_PROVIDER_RE = /^(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle)$/i;
const DATA_TECH_RE = /^(?:PostgreSQL|MySQL|MongoDB|SQLite|Supabase|Firebase|REST API|GraphQL|HubSpot|Salesforce)$/i;
const BACKEND_TECH_RE = /^(?:Node\.js|Express|Python|Django|Flask|FastAPI|Ruby on Rails|PHP|Laravel|Firebase|Supabase|REST API|GraphQL|AWS|Docker)$/i;

const PHYSICAL_GOODS_EVIDENCE_RE =
  /\b(?:physical\s+(?:products?|goods|items|merchandise)|shipped\s+goods|parcels?|ceramic\s+mugs?|mugs?|ceramics?|printed\s+(?:books?|textbooks?|study\s+guides?)|textbooks?|books?|clothing|apparel|t-?shirts?|shirts?|shoes?|footwear|furniture|hardware|electronics|appliances?|gadgets?|laptops?|phones?|accessories|jewelry|jewellery|handmade\s+(?:goods|items|crafts?|products?|mugs?))\b/i;

const DIGITAL_GOODS_EVIDENCE_RE =
  /\b(?:digital\s+(?:products?|goods|downloads?|ebooks?|e-?books?|templates?|assets?|courses?|files?|licen[cs]es?)|ebooks?|e-?books?|downloadable\s+(?:templates?|files?|ebooks?|guides?|pdfs?|products?)|instant\s+downloads?|software\s+licen[cs]es?|pdf\s+downloads?)\b/i;

const EXPLICIT_SHIPPING_EVIDENCE_RE =
  /\b(?:ship(?:ping|ped)?\s+(?:only\s+)?(?:within|across|in|to)|deliver(?:y|ing)?\s+(?:only\s+)?(?:within|across|in|to)|shipping|fulfil+ment|local\s+delivery|domestic\s+shipping)\b/i;

function isPhysicalProductsContext(findings) {
  return (
    findings.some(
      (f) =>
        f.field === 'product_nature' &&
        /^(?:Physical Products|Both|Physical and Digital)$/i.test(f.value ?? '') &&
        f.disposition !== 'explicitly_rejected'
    ) ||
    findings.some(
      (f) =>
        f.disposition !== 'explicitly_rejected' &&
        f.disposition !== 'deferred' &&
        typeof f.evidence === 'string' &&
        PHYSICAL_GOODS_EVIDENCE_RE.test(f.evidence)
    ) ||
    findings.some(
      (f) =>
        f.disposition !== 'explicitly_rejected' &&
        f.disposition !== 'deferred' &&
        /shipping/i.test(f.field ?? '') &&
        typeof f.evidence === 'string' &&
        EXPLICIT_SHIPPING_EVIDENCE_RE.test(f.evidence)
    )
  );
}

function hasBrowserOrWebPlatform(findings) {
  return (
    hasAnyField(findings, [
      'browser_compatibility',
      'supported_browsers',
      'desktop_and_mobile_browsers',
      'responsive_design',
      'platforms',
      'target_platforms',
    ]) ||
    hasEvidenceMatching(
      findings,
      /\b(?:desktop(?:\s*(?:,|and|or|\/)\s*(?:tablet|mobile))+(?:\s+browsers?)?|mobile\s+browsers?|web\s+browsers?|browser\s+support|modern\s+browsers?|responsive|(?:chrome|firefox|safari|edge)(?:\s*(?:,|and|or|\/)\s*(?:chrome|firefox|safari|edge))+)\b/i
    ) ||
    findings.some(
      (f) =>
        f.disposition === 'explicitly_rejected' &&
        (/\bmobile\s+app/i.test(f.evidence ?? '') || /mobile_app|native_app/i.test(f.field ?? ''))
    )
  );
}

function isConferenceOrEventOnlyContext(findings, projectClassification) {
  const hay = [
    ...(Array.isArray(projectClassification?.evidence)
      ? projectClassification.evidence.map((e) => e?.evidence ?? '')
      : []),
    ...findings
      .filter((f) => f.disposition !== 'explicitly_rejected' && f.disposition !== 'deferred')
      .map((f) => `${f.value ?? ''} ${f.evidence ?? ''}`),
  ].join(' ');

  const isEventConference =
    /\b(?:conference|summit|seminar|symposium|one[- ]day\s+event|event\s+registration|attendee\s+registration)\b/i.test(
      hay
    );
  const hasAppointmentSlotWorkflow =
    /\b(?:appointments?|time\s+slots?|slot\s+duration|repair|salon|clinic|book\s+(?:a\s+)?(?:slot|table|session))\b/i.test(
      hay
    ) || hasAnyField(findings, ['time_slots', 'slot_blocking', 'availability_rules', 'appointment_booking']);

  return isEventConference && !hasAppointmentSlotWorkflow;
}

function isDigitalProductsContext(findings) {
  return (
    findings.some(
      (f) =>
        f.field === 'product_nature' &&
        /^(?:Digital Products|Both|Physical and Digital)$/i.test(f.value ?? '') &&
        f.disposition !== 'explicitly_rejected'
    ) ||
    findings.some(
      (f) =>
        f.disposition !== 'explicitly_rejected' &&
        f.disposition !== 'deferred' &&
        typeof f.evidence === 'string' &&
        DIGITAL_GOODS_EVIDENCE_RE.test(f.evidence)
    )
  );
}

function isPreparedFoodContext(findings, projectClassification) {
  if (
    projectClassification?.types?.some(
      (t) => t === 'restaurant_website' || t === 'food_delivery'
    )
  ) {
    return true;
  }
  return findings.some(
    (f) =>
      f.disposition !== 'explicitly_rejected' &&
      /\b(?:food\s+menu|food\s+orders?|prepared\s+food|restaurant|takeaway|dine[- ]?in|meals?|dishes?)\b/i.test(
        `${f.value ?? ''} ${f.evidence ?? ''}`
      )
  );
}

function hasRegistrationRequest(findings) {
  return findings.some(
    (f) =>
      f.disposition !== 'explicitly_rejected' &&
      f.disposition !== 'superseded' &&
      (['account_creation', 'registration', 'customer_registration', 'user_registration', 'sign_up'].includes(
        f.field
      ) ||
        /\b(?:register|registration|sign\s*up|create\s+(?:an?\s+)?accounts?)\b/i.test(
          `${f.value ?? ''} ${f.evidence ?? ''}`
        ))
  );
}

function hasAuthMethodSpecified(findings) {
  return findings.some(
    (f) =>
      f.disposition !== 'explicitly_rejected' &&
      f.disposition !== 'superseded' &&
      ([
        'authentication_method',
        'auth_method',
        'otp_login',
        'email_password_login',
        'social_login',
        'sso',
      ].includes(f.field) ||
        /\b(?:email\s+(?:and|\/)\s+password|passwordless|otp|one[- ]time\s+pass(?:code|word)|phone\s+(?:number\s+)?(?:with\s+)?otp|sms\s+otp|google\s+(?:login|sign[- ]in)|oauth|sso|magic\s+link)\b/i.test(
          `${f.value ?? ''} ${f.evidence ?? ''}`
        ))
  );
}

function hasAnyAuthMention(findings) {
  return (
    hasAnyField(findings, [
      'user_authentication',
      'authentication_method',
      'account_creation',
      'registration',
      'customer_registration',
      'user_registration',
      'login',
      'user_login',
      'student_login',
    ]) ||
    hasRegistrationRequest(findings) ||
    hasAuthMethodSpecified(findings)
  );
}

function hasNotificationsAddressed(findings) {
  return findings.some(
    (f) =>
      f.disposition !== 'explicitly_rejected' &&
      f.disposition !== 'superseded' &&
      ([
        'notifications',
        'push_notifications',
        'order_notifications',
        'delivery_notifications',
        'email_notifications',
        'sms_notifications',
        'notification_preferences',
        'alerts',
      ].includes(f.field) ||
        /\b(?:push\s+notifications?|order\s+(?:confirmations?|status\s+updates?|notifications?)|delivery\s+notifications?)\b/i.test(
          `${f.field ?? ''} ${f.value ?? ''} ${f.evidence ?? ''}`
        ))
  );
}

function isInventoryRelevantContext(findings) {
  return (
    isPhysicalProductsContext(findings) ||
    hasEvidenceMatching(
      findings,
      /\b(?:stock|skus?|warehouse|variants?|sizes?\s+and\s+colors?)\b/i
    )
  );
}

function hasAnyField(findings, fields) {
  return findings.some((f) => fields.includes(f.field));
}

function hasRequestedField(findings, fields) {
  return findings.some(
    (f) => fields.includes(f.field) && f.disposition === 'requested'
  );
}

function hasTechMatching(findings, regex) {
  return findings.some(
    (f) => f.category === 'technology' && regex.test(f.value)
  );
}

function hasEvidenceMatching(findings, regex) {
  return findings.some(
    (f) => typeof f.evidence === 'string' && regex.test(f.evidence)
  );
}

function hasActiveOrUnclearPayment(findings) {
  return findings.some(
    (f) =>
      f.disposition !== 'explicitly_rejected' &&
      f.disposition !== 'superseded' &&
      ([
        'checkout',
        'online_checkout',
        'online_payment',
        'online_payments',
        'payment',
        'payment_acceptance',
        'payment_method',
        'payment_provider',
        'payment_gateway',
        'payment_gateway_selection',
        'cash_on_delivery',
        'in_person_payment',
        'pay_at_clinic',
        'pay_at_venue',
        'pay_after_service',
        'pay_after_repair',
        'payment_after_service',
        'payment_after_service_completion',
        'pay_technician',
        'cash_payment',
      ].includes(f.field) ||
        f.category === 'payment' ||
        /\b(?:online\s+(?:card\s+)?payments?|payment\s+gateway|online\s+checkout)\b/i.test(
          `${f.value ?? ''} ${f.evidence ?? ''}`
        ))
  );
}

const IN_PERSON_ARRANGEMENT_RE =
  /\b(?:at\s+(?:the\s+)?(?:venue|clinic|restaurant)|after\s+(?:repair|service|completion)|pay\s+(?:the\s+)?technician|in[- ]person|cash\s+on\s+delivery|\bcod\b|institute\s+office|pay\s+(?:at\s+)?office)\b/i;

function requiresOnlinePaymentProvider(findings) {
  const hasProviderAlready =
    hasAnyField(findings, ['payment_provider']) ||
    hasTechMatching(findings, PAYMENT_PROVIDER_RE);
  if (hasProviderAlready) {
    return false;
  }

  // Never ask payment_provider if online payment itself is excluded without another active online gateway request
  const hasConfirmedOnlineGatewayRequest = findings.some(
    (f) =>
      f.disposition === 'requested' &&
      (['online_payment', 'payment_gateway', 'checkout'].includes(f.field) ||
        /\b(?:online\s+(?:card\s+)?payment|payment\s+gateway|online\s+checkout)\b/i.test(
          `${f.value ?? ''} ${f.evidence ?? ''}`
        )) &&
      !IN_PERSON_ARRANGEMENT_RE.test(`${f.value ?? ''} ${f.evidence ?? ''}`)
  );

  if (!hasConfirmedOnlineGatewayRequest) {
    return false;
  }

  const hasRejectedOnlinePayment = findings.some(
    (f) =>
      (f.disposition === 'explicitly_rejected' || f.disposition === 'superseded') &&
      (['online_payment', 'online_card_payments', 'payment_gateway', 'checkout'].includes(
        f.field
      ) ||
        /\b(?:online\s+(?:card\s+)?payment|payment\s+gateway|online\s+checkout)\b/i.test(
          `${f.value ?? ''} ${f.evidence ?? ''}`
        ))
  );
  if (hasRejectedOnlinePayment) {
    return false;
  }

  return true;
}

const MISSING_RULES_BY_TYPE = {
  portfolio: [
    {
      field: 'page_count',
      category: 'scope',
      isApplicable: (findings, projectClassification) => {
        const complexRe =
          /\b(?:multi[- ]?page|multiple\s+pages|several\s+pages|complex\s+structure|custom\s+(?:pages?|sections?)|case\s+studies|blog|store|shop|client\s+portal)\b/i;
        return (
          findings.some(
            (f) =>
              f.disposition !== 'explicitly_rejected' &&
              f.disposition !== 'superseded' &&
              complexRe.test(f.evidence ?? '')
          ) ||
          (Array.isArray(projectClassification?.evidence) &&
            projectClassification.evidence.some((e) => complexRe.test(e?.evidence ?? '')))
        );
      },
      isAddressed: (findings) => hasAnyField(findings, ['page_count', 'scope_size']),
      reason: 'Multi-page or custom section structure was requested without specifying the number of pages.',
    },
  ],

  restaurant_website: [
    {
      field: 'contact_method',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'contact_form',
          'contact_phone',
          'contact_details',
          'booking',
          'table_reservations',
          'table_booking',
          'reservation_booking',
          'appointment_booking',
          'online_booking',
          'repair_booking',
          'service_booking',
          'confirmation_emails',
          'registration',
          'event_registration',
          'visitor_registration',
          'enquiries',
        ]) ||
        hasEvidenceMatching(
          findings,
          /\b(?:table\s+(?:booking|reservations?)|book\s+(?:a\s+)?table|contact\s+form|appointment\s+booking|online\s+(?:appointment\s+)?booking|register\s+online|event\s+registration)\b/i
        ),
      reason: 'Customer contact or table-reservation method was not specified.',
    },
    {
      field: 'content_ownership',
      category: 'content_assets',
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            (f.category === 'content_assets' ||
              f.category === 'responsibility' ||
              f.field === 'client_responsibility' ||
              f.field === 'vendor_responsibility' ||
              f.field === 'content_writing') &&
            !/\b(?:domain|hosting)\b/i.test(f.field ?? '')
        ),
      reason: 'Content, photography, and menu copy ownership were not specified.',
    },
    {
      field: 'checkout_payment',
      category: 'payment',
      isAddressed: (findings) =>
        hasActiveOrUnclearPayment(findings) ||
        hasEvidenceMatching(
          findings,
          /\b(?:pay\s+(?:at\s+(?:the\s+)?(?:restaurant|venue|clinic)|in\s+person)|in[- ]person\s+payment)\b/i
        ) ||
        findings.some(
          (f) => f.field === 'online_payment' && f.disposition === 'explicitly_rejected'
        ),
      reason: 'Payment collection method (in-person vs online) was not specified.',
    },
    {
      field: 'target_platforms',
      category: 'technology',
      isAddressed: (findings) => hasBrowserOrWebPlatform(findings),
      reason: 'Target web or mobile browser platforms were not specified.',
    },
  ],

  ecommerce: [
    {
      field: 'product_nature',
      category: 'scope',
      isApplicable: (findings, projectClassification) =>
        !isPreparedFoodContext(findings, projectClassification),
      isAddressed: (findings) =>
        hasAnyField(findings, ['product_nature']) ||
        isPhysicalProductsContext(findings) ||
        isDigitalProductsContext(findings),
      reason: 'Whether the store sells physical products, digital products, or both was not specified, which determines fulfillment and inventory scope.',
    },
    {
      field: 'product_catalog',
      category: 'feature',
      isApplicable: (findings) =>
        findings.some(
          (f) =>
            f.disposition === 'requested' &&
            /\b(?:product\s+categories|variants|sizes?\s+and\s+colou?rs?|sku\s+structure|catalog\s+structure)\b/i.test(
              f.evidence ?? ''
            )
        ),
      isAddressed: (findings) => hasAnyField(findings, ['product_catalog']),
      reason: 'Product catalog structure (categories, variants, and item details) was not specified.',
    },
    {
      field: 'checkout_payment',
      category: 'feature',
      isAddressed: (findings) => hasActiveOrUnclearPayment(findings),
      reason: 'Checkout flow and payment acceptance requirements were not specified.',
    },
    {
      field: 'payment_provider',
      category: 'payment',
      isApplicable: (findings) => requiresOnlinePaymentProvider(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, ['payment_provider']) ||
        hasTechMatching(findings, PAYMENT_PROVIDER_RE),
      reason: 'Online payment or checkout was requested, but no payment provider was specified.',
    },
    {
      field: 'shipping_fulfilment',
      category: 'feature',
      isApplicable: (findings) => isPhysicalProductsContext(findings),
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            f.disposition === 'requested' &&
            (/shipping|delivery/i.test(f.field ?? '') ||
              EXPLICIT_SHIPPING_EVIDENCE_RE.test(f.evidence ?? ''))
        ),
      reason: 'Shipping and physical fulfillment rules were not specified for physical products.',
    },
    {
      field: 'digital_delivery',
      category: 'feature',
      isApplicable: (findings) => isDigitalProductsContext(findings),
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            f.disposition === 'requested' &&
            (/\b(?:digital_delivery|download_links?|file_delivery)\b/i.test(f.field ?? '') ||
              /\b(?:instant\s+download|download\s+link|email\s+delivery|customer\s+(?:account\s+)?library|digital\s+delivery|digital\s+downloads?)\b/i.test(
                `${f.value ?? ''} ${f.evidence ?? ''}`
              ))
        ),
      reason: 'Digital product delivery or download access method was not specified.',
    },
    {
      field: 'inventory_management',
      category: 'feature',
      isApplicable: (findings) => isInventoryRelevantContext(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'inventory_management',
          'manage_inventory',
          'admin_dashboard',
          'stock_updates',
        ]) ||
        findings.some(
          (f) =>
            f.disposition !== 'explicitly_rejected' &&
            /\binventory\b/i.test(`${f.object ?? ''} ${f.value ?? ''}`)
        ),
      reason: 'Inventory tracking and stock management needs were not specified for physical/stocked items.',
    },
  ],

  dashboard: [
    {
      field: 'data_sources',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency', 'data_import', 'data_sources']) ||
        hasTechMatching(findings, DATA_TECH_RE) ||
        hasEvidenceMatching(findings, /\b(?:data\s+sources?|excel|csv)\b/i),
      reason: 'Data sources or integrations feeding the dashboard were not specified.',
    },
    {
      field: 'required_metrics',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'required_metrics',
          'weekly_reports',
          'sales_reports',
          'low_stock_alerts',
          'product_availability',
        ]) ||
        hasEvidenceMatching(
          findings,
          /\b(?:kpis?|metrics\s+for|charts?|graphs?|sales\s+reports?|low[- ]stock\s+alerts?)\b/i
        ),
      reason: 'Specific KPIs, metrics, or visualizations to display on the dashboard were not specified.',
    },
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some((f) => Boolean(f.actor)) ||
        findings.some(
          (f) => f.field === 'user_authentication' && f.disposition === 'explicitly_rejected'
        ),
      reason: 'User roles and access permissions were not specified for dashboard data visibility.',
    },
    {
      field: 'data_refresh',
      category: 'constraint',
      isAddressed: (findings) => hasAnyField(findings, ['data_refresh']),
      reason: 'Data refresh cadence (real-time, scheduled, or manual) was not specified.',
    },
  ],

  mobile_app: [
    {
      field: 'target_platforms',
      category: 'technology',
      isAddressed: (findings) =>
        hasTechMatching(findings, /^(?:iOS|Android)$/i) ||
        hasBrowserOrWebPlatform(findings) ||
        hasEvidenceMatching(findings, /\b(?:ios|android|cross[- ]platform)\b/i),
      reason: 'Target mobile platforms (iOS, Android, or both) were not specified.',
    },
    {
      field: 'backend_api',
      category: 'technology',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) ||
        hasTechMatching(findings, BACKEND_TECH_RE) ||
        hasEvidenceMatching(findings, /\b(?:backend|api|offline[- ]only)\b/i),
      reason: 'Backend or API requirements for app data sync and storage were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) => hasAnyAuthMention(findings),
      reason: 'User authentication requirements were not specified for the mobile application.',
    },
    {
      field: 'authentication_method',
      category: 'feature',
      isApplicable: (findings) =>
        hasRegistrationRequest(findings) && !hasAuthMethodSpecified(findings),
      isAddressed: (findings) => hasAuthMethodSpecified(findings),
      reason: 'Registration was requested, but the sign-in method (such as email and password or phone OTP) was not specified.',
    },
    {
      field: 'notifications',
      category: 'feature',
      isAddressed: (findings) => hasNotificationsAddressed(findings),
      reason: 'Push notification requirements were not specified.',
    },
  ],

  business_website: [
    {
      field: 'page_count',
      category: 'scope',
      isApplicable: (findings, projectClassification) => {
        const complexRe =
          /\b(?:multi[- ]?page|multiple\s+pages|several\s+pages|complex\s+structure|custom\s+(?:pages?|sections?))\b/i;
        return (
          findings.some(
            (f) =>
              f.disposition !== 'explicitly_rejected' &&
              f.disposition !== 'superseded' &&
              complexRe.test(f.evidence ?? '')
          ) ||
          (Array.isArray(projectClassification?.evidence) &&
            projectClassification.evidence.some((e) => complexRe.test(e?.evidence ?? '')))
        );
      },
      isAddressed: (findings) => hasAnyField(findings, ['page_count', 'scope_size']),
      reason: 'Multi-page structure was requested without specifying the page count.',
    },
    {
      field: 'content_ownership',
      category: 'content_assets',
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            f.category === 'content_assets' ||
            f.field === 'client_responsibility' ||
            f.field === 'vendor_responsibility'
        ),
      reason: 'Content and copywriting ownership was not specified.',
    },
    {
      field: 'contact_method',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'contact_form',
          'booking',
          'appointment_booking',
          'online_booking',
          'repair_booking',
          'service_booking',
          'confirmation_emails',
          'registration',
          'event_registration',
          'visitor_registration',
          'attendee_registration',
          'online_registration',
          'live_chat',
          'guest_enquiries',
          'enquiries',
        ]) ||
        findings.some(
          (f) =>
            f.disposition !== 'explicitly_rejected' &&
            /\b(?:online\s+(?:appointment\s+)?booking|book\s+(?:an?\s+)?(?:appointment|repair|service)|online\s+registration|event\s+registration|register\s+online)\b/i.test(
              f.evidence ?? ''
            )
        ),
      reason: 'Preferred customer contact method (e.g., contact form or booking) was not specified.',
    },
    {
      field: 'domain',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['domain']) || hasEvidenceMatching(findings, /\bdomain\b/i),
      reason: 'Domain ownership and setup responsibility were not specified.',
    },
    {
      field: 'hosting',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['hosting']) ||
        hasTechMatching(findings, HOSTING_TECH_RE) ||
        hasEvidenceMatching(findings, /\bhost(?:ing)?\b/i),
      reason: 'Hosting responsibility was not specified.',
    },
  ],

  web_application: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some(
          (f) => Boolean(f.actor) || Boolean(f.permissionEffect) || f.allowed === false
        ),
      reason: 'User roles and permission levels were not specified.',
    },
    {
      field: 'core_workflows',
      category: 'project_description',
      isAddressed: (findings) =>
        findings.some((f) => f.category === 'project_description') ||
        hasAnyField(findings, ['booking']) ||
        findings.filter(
          (f) =>
            f.category === 'feature' &&
            f.disposition === 'requested' &&
            f.allowed !== false &&
            (Boolean(f.action) || Boolean(f.object))
        ).length >= 2,
      reason: 'Primary user workflows and core actions were not clearly described.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) => hasAnyAuthMention(findings),
      reason: 'User authentication requirements were not specified.',
    },
    {
      field: 'authentication_method',
      category: 'feature',
      isApplicable: (findings) =>
        hasRegistrationRequest(findings) && !hasAuthMethodSpecified(findings),
      isAddressed: (findings) => hasAuthMethodSpecified(findings),
      reason: 'Registration was requested, but the sign-in method (such as email and password or phone OTP) was not specified.',
    },
    {
      field: 'data_integrations',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) || hasTechMatching(findings, DATA_TECH_RE),
      reason: 'Data storage and external integration requirements were not specified.',
    },
  ],

  booking_platform: [
    {
      field: 'booking_services',
      category: 'feature',
      isApplicable: (findings, projectClassification) =>
        !projectClassification?.types?.some(
          (t) => t === 'restaurant_website' || t === 'healthcare_website'
        ) && !isConferenceOrEventOnlyContext(findings, projectClassification),
      isAddressed: (findings) =>
        hasAnyField(findings, ['service_selection', 'services', 'repair_booking', 'appointment_booking']) ||
        hasEvidenceMatching(findings, /\b(?:services?|appointment\s+types?|treatments?|sessions?|repairs?)\b/i),
      reason: 'Available services, durations, and appointment types were not specified.',
    },
    {
      field: 'scheduling_rules',
      category: 'scope',
      isApplicable: (findings, projectClassification) =>
        !projectClassification?.types?.some(
          (t) => t === 'restaurant_website' || t === 'healthcare_website'
        ) && !isConferenceOrEventOnlyContext(findings, projectClassification),
      isAddressed: (findings) =>
        hasAnyField(findings, ['time_slots', 'slot_blocking', 'availability_rules']),
      reason: 'Working hours, time slot availability, and buffer or cancellation rules were not specified.',
    },
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some((f) => Boolean(f.actor)),
      reason: 'Staff and admin booking management permissions were not specified.',
    },
    {
      field: 'checkout_payment',
      category: 'payment',
      isAddressed: (findings) =>
        hasActiveOrUnclearPayment(findings) ||
        findings.some(
          (f) => f.field === 'online_payment' && f.disposition === 'explicitly_rejected'
        ),
      reason: 'Whether customers pay in person or online during booking was not specified.',
    },
    {
      field: 'payment_provider',
      category: 'payment',
      isApplicable: (findings) => requiresOnlinePaymentProvider(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, ['payment_provider']) ||
        hasTechMatching(findings, PAYMENT_PROVIDER_RE),
      reason: 'Online payment was requested for bookings, but no payment provider was specified.',
    },
  ],

  marketplace: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some((f) => Boolean(f.actor)),
      reason: 'User roles, onboarding, and moderation permissions across marketplace participants were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['user_authentication', 'account_creation', 'profile_creation']) ||
        hasEvidenceMatching(findings, /\bprofiles?\b/i),
      reason: 'Account registration and sign-in requirements for marketplace participants were not specified.',
    },
    {
      field: 'core_workflows',
      category: 'project_description',
      isAddressed: (findings) =>
        findings.some((f) => f.category === 'project_description') ||
        hasAnyField(findings, [
          'tutor_discovery',
          'booking',
          'enquiries',
          'purchase_order_placement',
          'profile_creation',
          'availability_scheduling',
          'tutor_verification',
          'reported_profile_management',
        ]),
      reason: 'Core matching, enquiry, or transaction workflows were not clearly specified.',
    },
    {
      field: 'payment_provider',
      category: 'payment',
      isApplicable: (findings) => requiresOnlinePaymentProvider(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, ['payment_provider']) ||
        hasTechMatching(findings, PAYMENT_PROVIDER_RE),
      reason: 'Payment processing was requested for the marketplace, but no payment provider was specified.',
    },
  ],

  learning_management: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some(
          (f) => Boolean(f.actor) || Boolean(f.permissionEffect) || f.allowed === false
        ),
      reason: 'Student, teacher, and administrator roles and permissions were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'user_authentication',
          'account_creation',
          'student_login',
          'user_login',
          'login',
          'authentication',
          'account_registration',
          'student_accounts',
        ]) ||
        findings.some(
          (f) =>
            f.disposition !== 'explicitly_rejected' &&
            /\b(?:log\s*in|login|sign\s*in|authentication|register|registration|student\s+accounts?)\b/i.test(
              `${f.field ?? ''} ${f.value ?? ''} ${f.evidence ?? ''}`
            )
        ) ||
        findings.some((f) => f.field === 'subscriptions' && f.disposition === 'explicitly_rejected'),
      reason: 'Sign-in and account registration requirements for learners and instructors were not specified.',
    },
    {
      field: 'core_workflows',
      category: 'project_description',
      isAddressed: (findings) =>
        findings.some((f) => f.category === 'project_description') ||
        hasAnyField(findings, [
          'course_enrolment',
          'recorded_lessons',
          'study_materials',
          'online_quizzes',
          'lesson_upload',
          'progress_tracking',
        ]) ||
        findings.filter(
          (f) =>
            f.category === 'feature' &&
            f.disposition === 'requested' &&
            f.allowed !== false &&
            (Boolean(f.actor) || Boolean(f.action) || Boolean(f.object))
        ).length >= 2,
      reason: 'Course delivery and learning workflows were not specified.',
    },
  ],

  project_management: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some(
          (f) => Boolean(f.actor) || Boolean(f.permissionEffect) || f.allowed === false
        ),
      reason: 'Team member and administrator roles and permissions were not specified.',
    },
    {
      field: 'core_workflows',
      category: 'project_description',
      isAddressed: (findings) =>
        findings.some((f) => f.category === 'project_description') ||
        hasAnyField(findings, [
          'task_creation',
          'task_assignment',
          'task_viewing',
          'status_updates',
          'document_upload',
          'due_dates',
          'comments',
          'project_creation',
          'project_crud',
          'reporting',
        ]) ||
        findings.filter(
          (f) =>
            f.category === 'feature' &&
            f.disposition === 'requested' &&
            f.allowed !== false &&
            (Boolean(f.action) || Boolean(f.object))
        ).length >= 2,
      reason: 'Core task and project collaboration workflows were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['user_authentication', 'account_creation']),
      reason: 'Team login and authentication requirements were not specified.',
    },
  ],

  healthcare_website: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some((f) => Boolean(f.actor)),
      reason: 'Patient and staff portal access permissions were not specified.',
    },
    {
      field: 'contact_method',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, [
          'contact_form',
          'booking',
          'appointment_requests',
          'appointment_booking',
        ]),
      reason: 'Preferred patient appointment or clinic contact channel was not specified.',
    },
    {
      field: 'compliance_security',
      category: 'constraint',
      isAddressed: (findings) => hasAnyField(findings, ['compliance_security']),
      reason: 'Patient data privacy and medical compliance requirements were not specified.',
    },
  ],

  food_delivery: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions', 'role_permission_restriction']) ||
        findings.some((f) => Boolean(f.actor)),
      reason: 'Customer, restaurant owner, and delivery partner roles were not specified.',
    },
    {
      field: 'target_platforms',
      category: 'technology',
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            f.category === 'technology' &&
            f.disposition === 'requested' &&
            /^(?:iOS|Android)$/i.test(f.value)
        ) ||
        hasBrowserOrWebPlatform(findings) ||
        hasEvidenceMatching(findings, /\b(?:web\s+app|cross[- ]platform)\b/i),
      reason: 'Current launch platforms (e.g., Android, web, or both) were not confirmed for initial release.',
    },
    {
      field: 'checkout_payment',
      category: 'payment',
      isAddressed: (findings) => hasActiveOrUnclearPayment(findings),
      reason: 'Active payment acceptance method (e.g., online payment gateway or card) was not specified.',
    },
    {
      field: 'authentication_method',
      category: 'feature',
      isApplicable: (findings) =>
        hasRegistrationRequest(findings) && !hasAuthMethodSpecified(findings),
      isAddressed: (findings) => hasAuthMethodSpecified(findings),
      reason: 'Registration was requested, but the sign-in method (such as email and password or phone OTP) was not specified.',
    },
  ],

  api_backend: [
    {
      field: 'api_endpoints',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['api_endpoints']),
      reason: 'Required API endpoints or operations were not specified.',
    },
    {
      field: 'api_consumers',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) ||
        hasEvidenceMatching(findings, /\b(?:consumers?|integrat(?:ing|e)\s+(?:with|apps?))\b/i),
      reason: 'API consumers or integrating systems were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['user_authentication', 'roles_permissions']) ||
        hasEvidenceMatching(findings, /\b(?:oauth|jwt|api\s+keys?)\b/i),
      reason: 'API authentication and authorization requirements were not specified.',
    },
    {
      field: 'data_storage_deployment',
      category: 'constraint',
      isAddressed: (findings) =>
        hasTechMatching(findings, DATA_TECH_RE) ||
        hasTechMatching(findings, HOSTING_TECH_RE) ||
        hasAnyField(findings, ['hosting']),
      reason: 'Data storage and deployment environment requirements were not specified.',
    },
  ],
};

/**
 * Detect context-aware missing requirements based on classified project types
 * and already addressed (confirmed, rejected, unclear, or needs_review) findings.
 *
 * @param {object} projectClassification
 * @param {Array<object>} classifiedFindings
 * @returns {Array<object>}
 */
export function detectMissingRequirements(
  projectClassification,
  classifiedFindings = []
) {
  const types = Array.isArray(projectClassification?.types)
    ? projectClassification.types
    : [];

  if (types.length === 0 || (types.length === 1 && types[0] === 'unknown')) {
    return [];
  }

  const safeFindings = Array.isArray(classifiedFindings) ? classifiedFindings : [];
  const missingItems = [];
  const seenFields = new Set();

  for (const projectType of types) {
    if (projectType === 'unknown') {
      continue;
    }

    const rules = MISSING_RULES_BY_TYPE[projectType] ?? [];
    for (const rule of rules) {
      if (seenFields.has(rule.field)) {
        continue;
      }
      if (
        typeof rule.isApplicable === 'function' &&
        !rule.isApplicable(safeFindings, projectClassification)
      ) {
        continue;
      }
      if (rule.isAddressed(safeFindings)) {
        continue;
      }

      seenFields.add(rule.field);
      missingItems.push({
        id: `missing-${String(missingItems.length + 1).padStart(3, '0')}`,
        field: rule.field,
        category: rule.category,
        value: null,
        status: 'missing',
        disposition: 'unknown',
        evidence: null,
        reason: rule.reason,
      });
    }
  }

  return missingItems;
}
