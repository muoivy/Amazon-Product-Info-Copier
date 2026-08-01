'use strict';

const copyButton = document.getElementById('copyButton');
const buttonLabel = document.getElementById('buttonLabel');
const pageState = document.querySelector('.page-state');
const pageStateTitle = document.getElementById('pageStateTitle');
const pageStateDetail = document.getElementById('pageStateDetail');
const resultMessage = document.getElementById('resultMessage');

let activeTabId = null;
let pageIsSupported = false;

function isAmazonDotComUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol.startsWith('http') &&
      (url.hostname === 'amazon.com' || url.hostname.endsWith('.amazon.com'));
  } catch {
    return false;
  }
}

function getAsinFromUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const match = url.pathname.match(
      /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i
    );
    return match ? match[1].toUpperCase() : '';
  } catch {
    return '';
  }
}

function setPageState(type, title, detail) {
  pageState.classList.remove('is-ready', 'is-error');
  if (type === 'ready') pageState.classList.add('is-ready');
  if (type === 'error') pageState.classList.add('is-error');

  pageStateTitle.textContent = title;
  pageStateDetail.textContent = detail;
}

function setResult(type, message) {
  resultMessage.className = `result-message is-${type}`;
  resultMessage.textContent = message;
}

function clearResult() {
  resultMessage.className = 'result-message';
  resultMessage.textContent = '';
}

function setLoading(isLoading) {
  copyButton.classList.toggle('is-loading', isLoading);
  copyButton.disabled = isLoading || !pageIsSupported;
  buttonLabel.textContent = isLoading
    ? 'Đang lấy dữ liệu…'
    : 'Copy thông tin sản phẩm';
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function initializePopup() {
  clearResult();

  try {
    const tab = await getActiveTab();
    activeTabId = tab?.id ?? null;

    if (!tab || activeTabId === null) {
      pageIsSupported = false;
      setPageState('error', 'Không tìm thấy tab đang mở', 'Hãy mở một trang sản phẩm Amazon.com.');
      copyButton.disabled = true;
      return;
    }

    if (!isAmazonDotComUrl(tab.url || '')) {
      pageIsSupported = false;
      setPageState('error', 'Không phải trang Amazon.com', 'Mở trang chi tiết sản phẩm Amazon rồi thử lại.');
      copyButton.disabled = true;
      return;
    }

    pageIsSupported = true;
    const asin = getAsinFromUrl(tab.url || '');
    setPageState(
      'ready',
      'Sẵn sàng copy dữ liệu',
      asin ? `ASIN từ URL: ${asin}` : 'Extension sẽ xác minh trang sản phẩm khi bạn bấm Copy.'
    );
    copyButton.disabled = false;
  } catch (error) {
    pageIsSupported = false;
    setPageState('error', 'Không thể kiểm tra trang hiện tại', error.message || 'Lỗi không xác định.');
    copyButton.disabled = true;
  }
}

async function writeTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();

    const copied = document.execCommand('copy');
    textarea.remove();

    if (!copied) {
      throw new Error('Không thể ghi dữ liệu vào clipboard.');
    }
  }
}

function formatSuccessMessage(payload) {
  const missingFields = [];
  if (!payload.data.category) missingFields.push('Category');
  if (!payload.data.ingredients) missingFields.push('Ingredients');
  if (!payload.data.aboutThisItem.length) missingFields.push('About this item');

  if (missingFields.length === 0) {
    return 'Đã copy đầy đủ Category, Title, Ingredients và About this item.';
  }

  return `Đã copy dữ liệu hiện có. Không tìm thấy ${missingFields.join(', ')} trên trang này.`;
}

function mapExtractionError(payload) {
  const messages = {
    UNSUPPORTED_SITE: 'Trang hiện tại không thuộc Amazon.com.',
    VERIFICATION_PAGE: 'Amazon đang hiển thị trang xác minh. Hãy hoàn tất xác minh rồi thử lại.',
    NOT_PRODUCT_PAGE: 'Không tìm thấy Product Title. Hãy mở đúng trang chi tiết sản phẩm hoặc tải lại trang.',
    EMPTY_RESULT: 'Không tìm thấy dữ liệu sản phẩm để copy.'
  };

  return messages[payload?.code] || payload?.message || 'Không thể lấy thông tin sản phẩm.';
}

async function copyProductInformation() {
  clearResult();
  setLoading(true);

  try {
    const tab = await getActiveTab();
    if (!tab?.id) {
      throw new Error('Không tìm thấy tab đang mở.');
    }

    if (!isAmazonDotComUrl(tab.url || '')) {
      throw new Error('Hãy mở trang chi tiết sản phẩm trên Amazon.com.');
    }

    activeTabId = tab.id;
    const executionResults = await chrome.scripting.executeScript({
      target: { tabId: activeTabId },
      files: ['extractor.js']
    });

    const payload = executionResults?.[0]?.result;
    if (!payload?.ok) {
      throw new Error(mapExtractionError(payload));
    }

    await writeTextToClipboard(payload.clipboardText);

    const message = formatSuccessMessage(payload);
    const type = payload.missingFields.length ? 'warning' : 'success';
    setResult(type, message);

    const asinDetail = payload.data.asin ? `ASIN: ${payload.data.asin}` : 'Đã xác minh trang sản phẩm.';
    setPageState('ready', 'Copy thành công', asinDetail);
  } catch (error) {
    setResult('error', error.message || 'Đã xảy ra lỗi khi copy dữ liệu.');
  } finally {
    setLoading(false);
  }
}

copyButton.addEventListener('click', copyProductInformation);
document.addEventListener('DOMContentLoaded', initializePopup);
