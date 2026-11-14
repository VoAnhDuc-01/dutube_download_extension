/**
 * YouTube Downloader Pro - Popup Controller
 * Connects directly to the in-page SABR muxer (Zero Redirects • No Login • Full Shorts & Watch support)
 */

(function () {
  'use strict';

  let currentVideoId = null;
  let currentVideoTitle = 'YouTube Video';
  let activeTabId = null;

  // DOM Elements
  const inputUrl = document.getElementById('input-yt-url');
  const btnFetchUrl = document.getElementById('btn-fetch-url');
  const loadingState = document.getElementById('loading-state');
  const loadingText = document.getElementById('loading-text');
  const previewCard = document.getElementById('video-preview-card');
  const videoThumb = document.getElementById('video-thumb');
  const videoTitle = document.getElementById('video-title');
  const videoAuthor = document.getElementById('video-author');
  const videoDurationBadge = document.getElementById('video-duration-badge');
  const navTabs = document.getElementById('nav-tabs');
  const tabPanels = document.querySelectorAll('.tab-panel');
  const videoList = document.getElementById('video-list');
  const audioList = document.getElementById('audio-list');
  const thumbList = document.getElementById('thumb-list');
  const historyList = document.getElementById('history-list');
  const btnClearHistory = document.getElementById('btn-clear-history');
  const popupToast = document.getElementById('popup-toast');

  /**
   * Temporary Toast Alert
   */
  function showToast(msg, duration = 3000) {
    popupToast.textContent = msg;
    popupToast.classList.remove('hidden');
    setTimeout(() => {
      popupToast.classList.add('hidden');
    }, duration);
  }

  /**
   * Switch Active Tab
   */
  function switchTab(tabId) {
    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === tabId);
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === tabId);
    });

    if (tabId === 'tab-history') {
      loadHistory();
    }
  }

  /**
   * Loading State
   */
  function setLoading(isLoading, text = 'Đang phân tích video...') {
    if (isLoading) {
      loadingText.textContent = text;
      loadingState.classList.remove('hidden');
      previewCard.classList.add('hidden');
    } else {
      loadingState.classList.add('hidden');
    }
  }

  /**
   * Load Video Information
   */
  async function loadVideo(videoId, fallbackUrl = '') {
    if (!videoId) return;

    currentVideoId = videoId;
    inputUrl.value = fallbackUrl || `https://www.youtube.com/watch?v=${videoId}`;

    setLoading(true, 'Đang phân tích video...');

    // 1. Try reading metadata directly from the active tab's DOM
    if (activeTabId) {
      try {
        const pageInfo = await new Promise((resolve) => {
          chrome.tabs.sendMessage(activeTabId, { action: 'GET_PAGE_INFO' }, (res) => {
            if (chrome.runtime.lastError) resolve(null);
            else resolve(res);
          });
        });

        if (pageInfo && pageInfo.videoId === videoId) {
          currentVideoTitle = pageInfo.title || 'YouTube Video';
          videoTitle.textContent = currentVideoTitle;
          videoAuthor.textContent = pageInfo.author || 'YouTube';
          videoThumb.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          videoDurationBadge.textContent = 'Trực tiếp';
          setLoading(false);
          previewCard.classList.remove('hidden');
          renderVideoStreams();
          renderAudioStreams();
          renderThumbnails();
          return;
        }
      } catch (e) {}
    }

    // 2. Fallback to oEmbed for metadata
    try {
      const oRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
      if (oRes.ok) {
        const oData = await oRes.json();
        currentVideoTitle = oData.title || 'YouTube Video';
        videoTitle.textContent = currentVideoTitle;
        videoAuthor.textContent = oData.author_name || 'YouTube';
        videoThumb.src = oData.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        videoDurationBadge.textContent = 'HD';
        setLoading(false);
        previewCard.classList.remove('hidden');
        renderVideoStreams();
        renderAudioStreams();
        renderThumbnails();
        return;
      }
    } catch (e) {}

    // 3. Default fallback
    setLoading(false);
    videoTitle.textContent = 'YouTube Video';
    videoAuthor.textContent = 'YouTube';
    videoThumb.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    previewCard.classList.remove('hidden');
    renderVideoStreams();
    renderAudioStreams();
    renderThumbnails();
  }

  /**
   * Render Video Streams Tab
   */
  function renderVideoStreams() {
    videoList.innerHTML = '';

    const formats = [
      { height: 720, name: 'MP4 720p HD', badge: 'badge-blue', badgeText: 'HD', desc: 'Độ phân giải chuẩn HD sắc nét, đủ tiếng và hình' },
      { height: 1080, name: 'MP4 1080p Full HD', badge: 'badge-red', badgeText: 'FHD', desc: 'Chất lượng cao nhất, cực kỳ sắc nét' },
      { height: 480, name: 'MP4 480p SD', badge: 'badge-purple', badgeText: 'SD', desc: 'Dung lượng nhẹ, phù hợp máy cấu hình vừa' },
      { height: 360, name: 'MP4 360p (Đủ tiếng)', badge: 'badge-green', badgeText: 'Nhanh nhất', desc: 'Tải nhanh nhất, tiết kiệm dữ liệu' }
    ];

    formats.forEach((f) => {
      const item = document.createElement('div');
      item.className = 'format-item';
      item.innerHTML = `
        <div class="format-info">
          <div class="format-name">${f.name} <span class="badge ${f.badge}">${f.badgeText}</span></div>
          <div class="format-desc">${f.desc}</div>
        </div>
        <button class="btn-download" data-height="${f.height}">Tải về</button>
      `;

      const btn = item.querySelector('button');
      btn.addEventListener('click', () => {
        btn.innerHTML = 'Đang tải...';
        btn.disabled = true;
        startDownloadFromPopup('video', f.height, 'mp4', btn);
      });

      videoList.appendChild(item);
    });
  }

  /**
   * Render Audio Streams Tab
   */
  function renderAudioStreams() {
    audioList.innerHTML = '';

    const audioOptions = [
      { container: 'm4a', name: 'Nhạc gốc M4A (AAC)', badge: 'badge-green', badgeText: 'AAC 128k', desc: 'Âm thanh gốc chất lượng cao từ YouTube, mở được trên mọi máy' },
      { container: 'opus', name: 'Âm thanh Opus (WebM)', badge: 'badge-purple', badgeText: 'Opus 160k', desc: 'Bitrate cao nhất, âm thanh trung thực nhất' }
    ];

    audioOptions.forEach((opt) => {
      const item = document.createElement('div');
      item.className = 'format-item';
      item.innerHTML = `
        <div class="format-info">
          <div class="format-name">${opt.name} <span class="badge ${opt.badge}">${opt.badgeText}</span></div>
          <div class="format-desc">${opt.desc}</div>
        </div>
        <button class="btn-download" data-container="${opt.container}">Tải nhạc</button>
      `;

      const btn = item.querySelector('button');
      btn.addEventListener('click', () => {
        btn.innerHTML = 'Đang tải...';
        btn.disabled = true;
        startDownloadFromPopup('audio', null, opt.container, btn);
      });

      audioList.appendChild(item);
    });
  }

  /**
   * Render Thumbnails Tab
   */
  function renderThumbnails() {
    if (!currentVideoId) return;
    const thumbs = YTHelpers.getThumbnailUrls(currentVideoId);
    thumbList.innerHTML = '';

    thumbs.forEach((t) => {
      const item = document.createElement('div');
      item.className = 'format-item';
      item.innerHTML = `
        <div class="format-info">
          <div class="format-name">${t.quality}</div>
          <div class="format-desc">${t.resolution} - Ảnh JPG sắc nét</div>
        </div>
        <button class="btn-download secondary" data-url="${t.url}" data-name="${t.name}">Tải ảnh</button>
      `;

      item.querySelector('button').addEventListener('click', (e) => {
        const url = e.target.getAttribute('data-url');
        const filename = `${YTHelpers.sanitizeFilename(currentVideoTitle)}_${e.target.getAttribute('data-name')}`;
        showToast('Đang tải ảnh bìa về máy...', 2500);
        chrome.runtime.sendMessage({
          action: 'START_DOWNLOAD',
          url,
          filename,
          title: currentVideoTitle,
          videoId: currentVideoId,
          quality: 'Ảnh bìa',
          type: 'thumbnail'
        });
      });

      thumbList.appendChild(item);
    });
  }

  /**
   * Start in-page download coordinated through the active YouTube tab
   */
  function startDownloadFromPopup(mode, height, container, triggerBtn) {
    if (!activeTabId) {
      showToast('Hãy mở video này trên tab YouTube để tải trực tiếp!', 3500);
      if (triggerBtn) {
        triggerBtn.innerHTML = 'Tải lại';
        triggerBtn.disabled = false;
      }
      return;
    }

    showToast('Đang kết nối luồng tải YouTube...', 2500);

    // Send instruction to the YouTube tab content script
    chrome.tabs.sendMessage(activeTabId, {
      action: 'TRIGGER_INPAGE_DOWNLOAD',
      videoId: currentVideoId,
      mode,
      height,
      container
    }, (res) => {
      if (chrome.runtime.lastError) {
        showToast('Hãy bấm F5 lại trang YouTube để kích hoạt tải!', 4000);
        if (triggerBtn) {
          triggerBtn.innerHTML = 'Tải lại';
          triggerBtn.disabled = false;
        }
      }
    });
  }

  /**
   * Listen for download progress updates relayed from the content script
   */
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'INPAGE_DOWNLOAD_PROGRESS') {
      const { phase, ratio, message: progressMsg } = message;
      if (phase === 'prepare') {
        showToast('Đang chuẩn bị luồng dữ liệu...');
      } else if (phase === 'download') {
        const pct = ratio != null ? Math.round(ratio * 100) : 0;
        showToast(`Đang tải về máy: ${pct}%`, 1500);
      } else if (phase === 'mux') {
        showToast('Đang xuất file hoàn chỉnh...', 2000);
      } else if (phase === 'done') {
        showToast('✓ Tải thành công! Kiểm tra thư mục Downloads.', 4000);
        document.querySelectorAll('.btn-download').forEach((btn) => {
          if (btn.disabled) {
            btn.innerHTML = '✓ Đã tải';
            btn.disabled = false;
          }
        });
      } else if (phase === 'error') {
        showToast(progressMsg || 'Lỗi tải video.', 4000);
        document.querySelectorAll('.btn-download').forEach((btn) => {
          if (btn.disabled) {
            btn.innerHTML = 'Tải lại';
            btn.disabled = false;
          }
        });
      }
    }
  });

  /**
   * Render History
   */
  function loadHistory() {
    chrome.runtime.sendMessage({ action: 'GET_DOWNLOAD_HISTORY' }, (res) => {
      const history = res?.history || [];
      if (!history.length) {
        historyList.innerHTML = '<p class="empty-state">Chưa có lịch sử tải nào.</p>';
        return;
      }

      historyList.innerHTML = '';
      history.forEach((h) => {
        const div = document.createElement('div');
        div.className = 'history-item';
        const dateStr = new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        div.innerHTML = `
          <div class="history-item-title" title="${escapeHtml(h.title)}">${escapeHtml(h.title)}</div>
          <div class="history-item-meta">
            <span>Định dạng: ${h.quality || h.type}</span> • <span>${dateStr}</span>
          </div>
        `;
        historyList.appendChild(div);
      });
    });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // --- Events ---

  navTabs.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.nav-tab');
    if (tabBtn) {
      switchTab(tabBtn.getAttribute('data-tab'));
    }
  });

  btnFetchUrl.addEventListener('click', () => {
    const rawUrl = inputUrl.value.trim();
    const vid = YTHelpers.extractVideoId(rawUrl);
    if (!vid) {
      showToast('Đường dẫn YouTube không hợp lệ.');
      return;
    }
    loadVideo(vid, rawUrl);
  });

  inputUrl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      btnFetchUrl.click();
    }
  });

  btnClearHistory.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'CLEAR_DOWNLOAD_HISTORY' }, () => {
      showToast('Đã xóa toàn bộ lịch sử.');
      loadHistory();
    });
  });

  // Startup: Detect Active YouTube Tab
  async function init() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        activeTabId = tab.id;
        if (tab.url) {
          const vid = YTHelpers.extractVideoId(tab.url);
          if (vid) {
            loadVideo(vid, tab.url);
            return;
          }
        }
      }
    } catch (e) {
      console.warn('Error reading active tab:', e);
    }

    inputUrl.placeholder = 'Dán link video YouTube vào đây...';
  }

  init();
})();
