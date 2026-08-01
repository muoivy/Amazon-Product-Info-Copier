(async () => {
  'use strict';

  const TITLE_WAIT_TIMEOUT_MS = 3000;
  const TITLE_POLL_INTERVAL_MS = 120;

  function normalizeText(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[\t\r\n ]+/g, ' ')
      .trim();
  }

  function uniqueValues(values) {
    const seen = new Set();
    const result = [];

    for (const value of values) {
      const normalized = normalizeText(value);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      result.push(normalized);
    }

    return result;
  }

  function isAmazonDotComHost(hostname) {
    return hostname === 'amazon.com' || hostname.endsWith('.amazon.com');
  }

  function isVerificationPage() {
    if (
      document.querySelector('#captchacharacters') ||
      document.querySelector('form[action*="validateCaptcha"]') ||
      document.querySelector('img[src*="captcha"]')
    ) {
      return true;
    }

    const text = normalizeText(document.body?.textContent).slice(0, 5000).toLowerCase();
    return text.includes('sorry, we just need to make sure you\'re not a robot') ||
      text.includes('enter the characters you see below');
  }

  function getValidAsin(value) {
    const asin = normalizeText(value).toUpperCase();
    return /^[A-Z0-9]{10}$/.test(asin) ? asin : '';
  }

  function extractAsin() {
    const inputSelectors = [
      'input#ASIN',
      'input[name="ASIN"]',
      'input[name="asin"]',
      'input[name="ASIN.0"]'
    ];

    for (const selector of inputSelectors) {
      const asin = getValidAsin(document.querySelector(selector)?.value);
      if (asin) return asin;
    }

    const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || '';
    const candidateUrls = [location.href, canonicalUrl];
    const asinPattern = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i;

    for (const candidateUrl of candidateUrls) {
      const match = candidateUrl.match(asinPattern);
      const asin = getValidAsin(match?.[1]);
      if (asin) return asin;
    }

    return '';
  }

  async function waitForProductTitle() {
    const selectors = [
      'h1#title span#productTitle',
      'h1 #productTitle',
      '#productTitle:not(input)'
    ];
    const startedAt = Date.now();

    while (Date.now() - startedAt < TITLE_WAIT_TIMEOUT_MS) {
      for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (normalizeText(element?.textContent)) return element;
      }

      await new Promise((resolve) => setTimeout(resolve, TITLE_POLL_INTERVAL_MS));
    }

    return null;
  }

  function extractProductTitle(titleElement) {
    const title = normalizeText(titleElement?.textContent);
    if (title) return title;

    const openGraphTitle = normalizeText(
      document.querySelector('meta[property="og:title"]')?.content
    );
    return openGraphTitle.replace(/\s*[-|:]\s*Amazon\.com.*$/i, '').trim();
  }

  function extractCategory() {
    const containerSelectors = [
      '#wayfinding-breadcrumbs_feature_div',
      '[data-feature-name="wayfinding-breadcrumbs"]',
      '#wayfinding-breadcrumbs_container'
    ];

    for (const selector of containerSelectors) {
      const container = document.querySelector(selector);
      if (!container) continue;

      const parts = uniqueValues(
        [...container.querySelectorAll('a')].map((link) => link.textContent)
      );

      if (parts.length) return parts.join('›');
    }

    return '';
  }

  function cleanIngredientsText(value) {
    return normalizeText(value).replace(/^ingredients\s*:?\s*/i, '').trim();
  }

  function extractIngredientsFromDedicatedAccordion() {
    const selectors = [
      '#nutritionalInfoAndIngredients_feature_div #nic-ingredients-content',
      '[data-a-expander-name="nic-ingredients-expander"] #nic-ingredients-content',
      '#nic-ingredients-content',
      '[data-a-expander-name="nic-ingredients-expander"] .a-expander-content'
    ];

    for (const selector of selectors) {
      const text = cleanIngredientsText(document.querySelector(selector)?.textContent);
      if (text) return text;
    }

    return '';
  }

  function extractIngredientsFromImportantInformation() {
    const scopeSelectors = [
      '#important-information',
      '#importantInformation_feature_div'
    ];

    for (const scopeSelector of scopeSelectors) {
      const scope = document.querySelector(scopeSelector);
      if (!scope) continue;

      const possibleLabels = scope.querySelectorAll(
        'h3, h4, h5, .a-text-bold, .a-size-base-plus'
      );

      for (const label of possibleLabels) {
        const labelText = normalizeText(label.textContent)
          .replace(/:$/, '')
          .toLowerCase();
        if (labelText !== 'ingredients') continue;

        let sibling = label.nextElementSibling;
        while (sibling) {
          if (sibling.matches('h1, h2, h3, h4, h5, h6')) break;

          const text = cleanIngredientsText(sibling.textContent);
          if (text) return text;
          sibling = sibling.nextElementSibling;
        }
      }
    }

    return '';
  }

  function extractIngredients() {
    return extractIngredientsFromDedicatedAccordion() ||
      extractIngredientsFromImportantInformation();
  }

  function isExcludedBullet(element) {
    return Boolean(element.closest([
      '#pqv-feature-bullets',
      '[id*="quick-view"]',
      '[id*="quickView"]',
      '#comparison_table',
      '#product-comparison_feature_div',
      '[data-cel-widget*="comparison"]',
      '#similarities_feature_div'
    ].join(', ')));
  }

  function extractBulletGroup(selector) {
    const ignoredValues = new Set([
      'see more',
      'see less',
      'show more',
      'show less'
    ]);

    const values = [...document.querySelectorAll(selector)]
      .filter((element) => !isExcludedBullet(element))
      .map((element) => normalizeText(element.textContent))
      .filter((value) => value && !ignoredValues.has(value.toLowerCase()));

    return uniqueValues(values);
  }

  function extractAboutThisItem() {
    const selectorGroups = [
      '#voyagerAccordian_feature_div #topHighlight #feature-bullets ul > li .a-list-item',
      '#featurebullets_feature_div #feature-bullets ul > li .a-list-item',
      '#feature-bullets ul > li .a-list-item'
    ];

    for (const selector of selectorGroups) {
      const bullets = extractBulletGroup(selector);
      if (bullets.length) return bullets;
    }

    return [];
  }

  function formatClipboardText(data) {
    const lines = [];

    if (data.category) lines.push(`Category: ${data.category}`);
    lines.push(`Tên sản phẩm: ${data.title}`);

    if (data.ingredients) {
      lines.push(`Ingredients: ${data.ingredients}`);
    }

    if (data.aboutThisItem.length) {
      lines.push('', 'Top highlights', 'About this item', ...data.aboutThisItem);
    }

    return lines.join('\n').trim();
  }

  if (!isAmazonDotComHost(location.hostname)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_SITE',
      message: 'The current page is not on Amazon.com.'
    };
  }

  if (isVerificationPage()) {
    return {
      ok: false,
      code: 'VERIFICATION_PAGE',
      message: 'Amazon verification page detected.'
    };
  }

  const titleElement = await waitForProductTitle();
  const title = extractProductTitle(titleElement);

  if (!title) {
    return {
      ok: false,
      code: 'NOT_PRODUCT_PAGE',
      message: 'Product title was not found.'
    };
  }

  const data = {
    asin: extractAsin(),
    category: extractCategory(),
    title,
    ingredients: extractIngredients(),
    aboutThisItem: extractAboutThisItem()
  };

  const clipboardText = formatClipboardText(data);
  if (!clipboardText) {
    return {
      ok: false,
      code: 'EMPTY_RESULT',
      message: 'No product information was found.'
    };
  }

  const missingFields = [];
  if (!data.category) missingFields.push('category');
  if (!data.ingredients) missingFields.push('ingredients');
  if (!data.aboutThisItem.length) missingFields.push('aboutThisItem');

  return {
    ok: true,
    data,
    clipboardText,
    missingFields
  };
})();
