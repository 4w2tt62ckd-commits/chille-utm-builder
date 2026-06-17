/* ── Topic cleaner ── */

function cleanTopic(raw) {
  return raw
    .toLowerCase()
    .replace(/[\s\-]+/g, '_')          // spaces and hyphens → underscore
    .replace(/[^a-z0-9_]/g, '')        // strip anything else
    .replace(/_+/g, '_')               // collapse multiple underscores
    .replace(/^_+|_+$/g, '');          // trim leading/trailing underscores
}

/* ── URL builder ── */

function buildUrl(rawUrl, preset, topicRaw, manualFields) {
  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return { error: 'Please enter a valid URL, starting with https://' };
  }

  const params = url.searchParams;

  // Detect and remove existing UTM params
  const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  let hadExistingUtms = false;
  for (const key of utmKeys) {
    if (params.has(key)) {
      hadExistingUtms = true;
      params.delete(key);
    }
  }

  let source, medium, campaign, content;

  if (preset.manual) {
    source = manualFields.source.trim().toLowerCase();
    medium = manualFields.medium.trim().toLowerCase();
    campaign = manualFields.campaign.trim().toLowerCase();
    // Content always comes from the shared topic field for manual too
    content = cleanTopic(topicRaw || '');
    if (!source || !medium || !campaign) {
      return { error: 'Please fill in source, medium, and campaign for manual mode.' };
    }
    if (!content) {
      return { error: 'topic' };
    }
  } else {
    source = preset.source;
    medium = preset.medium;
    campaign = preset.campaign;
    if (preset.needsTopic) {
      content = cleanTopic(topicRaw || '');
      if (!content) {
        return { error: 'topic' };
      }
    } else {
      content = preset.content;
    }
  }

  params.set('utm_source', source);
  params.set('utm_medium', medium);
  params.set('utm_campaign', campaign);
  params.set('utm_content', content);

  // Reconstruct — new URL() keeps hash in url.hash, so toString() is safe
  url.search = params.toString();
  return { url: url.toString(), hadExistingUtms, content };
}

/* ── Plain-English summary ── */

function makeSummary(preset, content, manualFields) {
  if (preset.manual) {
    return `${manualFields.source} / ${manualFields.medium} link for "${content}"`;
  }
  const labelMap = {
    fb_post: 'Facebook post',
    fb_bio: 'Facebook bio / profile',
    ig_post: 'Instagram post',
    ig_story: 'Instagram story',
    ig_bio: 'Instagram bio / profile',
    tt_video: 'TikTok video',
    tt_bio: 'TikTok bio',
    yt_video: 'YouTube video description',
    yt_channel: 'YouTube channel / about',
    qr_review: 'QR review card',
  };
  const place = labelMap[preset.id] || preset.label;
  if (!preset.needsTopic) return `${place} link`;
  return `${place} link for "${content}"`;
}

/* ── DOM refs ── */

const urlInput     = document.getElementById('url-input');
const urlError     = document.getElementById('url-error');
const topicSection = document.getElementById('topic-section');
const topicInput   = document.getElementById('topic-input');
const topicError   = document.getElementById('topic-error');
const generateBtn  = document.getElementById('generate-btn');
const resultCard   = document.getElementById('result-card');
const resultSummary= document.getElementById('result-summary');
const resultUrlBox = document.getElementById('result-url-box');
const warningBanner= document.getElementById('warning-banner');
const copyBtn      = document.getElementById('copy-btn');
const resetBtn     = document.getElementById('reset-btn');
const advancedToggle = document.getElementById('advanced-toggle');
const advancedPanel  = document.getElementById('advanced-panel');
const manualSource   = document.getElementById('manual-source');
const manualMedium   = document.getElementById('manual-medium');
const manualCampaign = document.getElementById('manual-campaign');

let selectedPreset = null;
let generatedUrl   = '';

/* ── Build preset buttons ── */

const presetGroups = document.getElementById('preset-groups');
const groups = {};

PRESETS.filter(p => !p.manual).forEach(preset => {
  if (!groups[preset.group]) {
    groups[preset.group] = document.createElement('div');
    groups[preset.group].className = 'preset-group';

    const groupLabel = document.createElement('div');
    groupLabel.className = 'preset-group-label';
    groupLabel.textContent = preset.group;
    groups[preset.group].appendChild(groupLabel);

    const btns = document.createElement('div');
    btns.className = 'preset-buttons';
    groups[preset.group].appendChild(btns);

    presetGroups.appendChild(groups[preset.group]);
  }

  const btn = document.createElement('button');
  btn.className = 'preset-btn';
  btn.type = 'button';
  btn.dataset.id = preset.id;
  btn.innerHTML = `
    <span class="btn-icon">${preset.icon}</span>
    <span class="btn-label">${preset.label}</span>
    <span class="btn-check">✓</span>
  `;
  btn.addEventListener('click', () => selectPreset(preset, btn));

  groups[preset.group].querySelector('.preset-buttons').appendChild(btn);
});

function showTopicSection(needsTopic) {
  if (needsTopic) {
    topicSection.style.display = '';
    // Smooth focus after the section appears
    setTimeout(() => topicInput.focus(), 60);
  } else {
    topicSection.style.display = 'none';
    topicError.classList.remove('visible');
    topicInput.classList.remove('error');
  }
}

function selectPreset(preset, btn) {
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedPreset = preset;

  // Collapse advanced panel
  advancedPanel.classList.remove('open');
  advancedToggle.classList.remove('open');
  advancedToggle.setAttribute('aria-expanded', 'false');

  showTopicSection(preset.needsTopic);
  hideResult();
}

/* ── Advanced / manual toggle ── */

advancedToggle.addEventListener('click', () => {
  const isOpen = advancedPanel.classList.toggle('open');
  advancedToggle.classList.toggle('open', isOpen);
  advancedToggle.setAttribute('aria-expanded', String(isOpen));

  if (isOpen) {
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('selected'));
    selectedPreset = PRESETS.find(p => p.manual);
    // Manual always needs a topic (used as utm_content)
    showTopicSection(true);
    hideResult();
  } else {
    selectedPreset = null;
    showTopicSection(false);
  }
});

/* ── Topic field: live clean ── */

topicInput.addEventListener('input', () => {
  const cleaned = cleanTopic(topicInput.value);
  if (topicInput.value !== cleaned) {
    const start = topicInput.selectionStart;
    topicInput.value = cleaned;
    topicInput.setSelectionRange(start, start);
  }
  topicError.classList.remove('visible');
  topicInput.classList.remove('error');
});

/* ── URL field: clear error on change ── */

urlInput.addEventListener('input', () => {
  urlInput.classList.remove('error');
  urlError.classList.remove('visible');
});

/* ── Generate ── */

generateBtn.addEventListener('click', () => {
  let valid = true;

  // Validate URL
  const rawUrl = urlInput.value.trim();
  if (!rawUrl) {
    urlError.textContent = 'Please paste the page URL.';
    urlError.classList.add('visible');
    urlInput.classList.add('error');
    valid = false;
  } else {
    try {
      new URL(rawUrl);
      urlInput.classList.remove('error');
      urlError.classList.remove('visible');
    } catch {
      urlError.textContent = "That doesn't look like a valid URL. Make sure it starts with https://";
      urlError.classList.add('visible');
      urlInput.classList.add('error');
      valid = false;
    }
  }

  // Validate preset selection
  if (!selectedPreset) {
    document.getElementById('step-platform').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  // Validate topic when shown
  if (topicSection.style.display !== 'none') {
    const cleaned = cleanTopic(topicInput.value);
    if (!cleaned) {
      topicError.textContent = 'Please describe what this link is about — a word or two is enough.';
      topicError.classList.add('visible');
      topicInput.classList.add('error');
      valid = false;
    }
  }

  if (!valid) return;

  const manualFields = {
    source: manualSource.value,
    medium: manualMedium.value,
    campaign: manualCampaign.value,
  };

  const result = buildUrl(rawUrl, selectedPreset, topicInput.value, manualFields);

  if (result.error === 'topic') {
    topicError.textContent = 'Please describe what this link is about — a word or two is enough.';
    topicError.classList.add('visible');
    topicInput.classList.add('error');
    return;
  }

  if (result.error) {
    if (result.error.toLowerCase().includes('url')) {
      urlError.textContent = result.error;
      urlError.classList.add('visible');
      urlInput.classList.add('error');
    } else {
      warningBanner.textContent = result.error;
      warningBanner.classList.add('visible');
    }
    return;
  }

  showResult(result);
});

function showResult({ url, hadExistingUtms, content }) {
  generatedUrl = url;

  if (hadExistingUtms) {
    warningBanner.textContent = "This URL already had tracking parameters — we've replaced them with the correct Chille values.";
    warningBanner.classList.add('visible');
  } else {
    warningBanner.classList.remove('visible');
  }

  const summary = makeSummary(selectedPreset, content, {
    source: manualSource.value,
    medium: manualMedium.value,
    campaign: manualCampaign.value,
  });
  resultSummary.innerHTML = `<strong>${summary}</strong>`;

  const [base, queryAndHash] = splitForDisplay(url);
  resultUrlBox.innerHTML = escapeHtml(base) + highlightUtms(queryAndHash);

  resultCard.classList.add('visible');
  resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  copyBtn.textContent = '📋 Copy link';
  copyBtn.classList.remove('copied');
}

function hideResult() {
  resultCard.classList.remove('visible');
  warningBanner.classList.remove('visible');
  generatedUrl = '';
}

/* ── Syntax highlight UTMs in result ── */

function splitForDisplay(url) {
  const qIdx = url.indexOf('?');
  if (qIdx === -1) return [url, ''];
  return [url.slice(0, qIdx), url.slice(qIdx)];
}

function highlightUtms(queryAndHash) {
  if (!queryAndHash) return '';
  const hashIdx = queryAndHash.indexOf('#');
  const query = hashIdx === -1 ? queryAndHash : queryAndHash.slice(0, hashIdx);
  const hash  = hashIdx === -1 ? '' : queryAndHash.slice(hashIdx);

  const highlighted = escapeHtml(query).replace(
    /([?&])(utm_[^=&]+=[^&#]*)/g,
    (_, sep, pair) => `${escapeHtml(sep)}<span class="utm-highlight">${escapeHtml(pair)}</span>`
  );

  return highlighted + escapeHtml(hash);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ── Copy ── */

copyBtn.addEventListener('click', async () => {
  if (!generatedUrl) return;
  try {
    await navigator.clipboard.writeText(generatedUrl);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = generatedUrl;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  copyBtn.textContent = '✓ Copied!';
  copyBtn.classList.add('copied');
  setTimeout(() => {
    copyBtn.textContent = '📋 Copy link';
    copyBtn.classList.remove('copied');
  }, 2500);
});

/* ── Reset ── */

resetBtn.addEventListener('click', () => {
  urlInput.value = '';
  urlInput.classList.remove('error');
  urlError.classList.remove('visible');

  topicInput.value = '';
  topicInput.classList.remove('error');
  topicError.classList.remove('visible');
  topicSection.style.display = 'none';

  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('selected'));
  selectedPreset = null;

  advancedPanel.classList.remove('open');
  advancedToggle.classList.remove('open');
  advancedToggle.setAttribute('aria-expanded', 'false');
  manualSource.value = '';
  manualMedium.value = '';
  manualCampaign.value = '';

  hideResult();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
