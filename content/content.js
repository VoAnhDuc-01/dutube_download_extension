/**
 * YouTube Downloader Pro - Content Script
 * In-Page Direct Download Controller (Zero Redirects • Zero Login • Full Shorts & Watch support)
 */

(function () {
  'use strict';

  let currentVideoId = null;
  let activeModal = null;
  let currentActiveJob = null;

  const SVG_DOWNLOAD_ICON = `
    <svg viewBox="0 0 24 24" width="18" height="18">
      <path fill="currentColor" d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5 5-5-5h3V9h4v4h3z"/>
    </svg>
  `;

  const SVG_CLOSE_ICON = `
    <svg viewBox="0 0 24 24" width="20" height="20">
      <path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
    </svg>
  `;

  /**
   * Floating Toast Notification with Progress Bar
   */
  function showToast(message, type = 'info', progress = null, duration = 3000) {
    let toast = document.querySelector('.yt-dl-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'yt-dl-toast';
      document.body.appendChild(toast);
    }

    toast.className = `yt-dl-toast ${type}`;
    let progHtml = '';
    if (progress !== null) {
      const pct = Math.round(progress * 100);
      progHtml = `
        <div style="width: 100%; height: 4px; background: rgba(255,255,255,0.2); border-radius: 2px; margin-top: 6px; overflow: hidden;">
          <div style="width: ${pct}%; height: 100%; background: #22c55e; transition: width 0.2s ease;"></div>
        </div>
      `;
    }

    toast.innerHTML = `<span>${message}</span>${progHtml}`;

    if (toast._timer) clearTimeout(toast._timer);
    if (duration > 0) {
      toast._timer = setTimeout(() => {
        if (toast.parentNode) {
          toast.style.opacity = '0';
          toast.style.transform = 'translateY(10px)';
          toast.style.transition = 'all 0.25s ease';
          setTimeout(() => toast.remove(), 250);
        }
      }, duration);
    }
  }

  /**
   * Extract video ID from URL or active Shorts renderer
   */
  function getCurrentVideoId() {
    const shortsMatch = window.location.pathname.match(/\/shorts\/([a-zA-Z0-9_-]+)/);
    if (shortsMatch) return shortsMatch[1];

    if (typeof YTHelpers !== 'undefined' && YTHelpers.extractVideoId) {
      const vid = YTHelpers.extractVideoId(window.location.href);
      if (vid) return vid;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.has('v')) return params.get('v');

    return null;
  }

  /**
   * Get title and author from DOM
   */
  function getPageMetadata() {
    let title = '';
    const titleEl =
      document.querySelector('ytd-reel-video-renderer[is-active] h2.title') ||
      document.querySelector('ytd-reel-video-renderer[is-active] .title') ||
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('#title h1 yt-formatted-string') ||
      document.querySelector('ytd-watch-metadata #title');

    if (titleEl && titleEl.textContent.trim()) {
      title = titleEl.textContent.trim();
    } else {
      title = document.title.replace(' - YouTube', '').trim() || 'YouTube Video';
    }

    let author = '';
    const authorEl =
      document.querySelector('ytd-reel-video-renderer[is-active] #channel-name') ||
      document.querySelector('ytd-channel-name a') ||
      document.querySelector('#owner #channel-name a') ||
      document.querySelector('#upload-info ytd-channel-name a');

    if (authorEl && authorEl.textContent.trim()) {
      author = authorEl.textContent.trim();
    } else {
      author = 'YouTube Creator';
    }

    return { title, author };
  }

  /**
   * Listen to progress events from the in-page SABR muxer (main-engine.js)
   */
  document.addEventListener('ytdl:progress', (e) => {
    let data;
    try {
      data = JSON.parse(e.detail);
    } catch (err) {
      return;
    }

    const { jobId, phase, ratio, message, result } = data;

    // Relay to popup if open
    chrome.runtime.sendMessage({
      action: 'INPAGE_DOWNLOAD_PROGRESS',
      jobId,
      phase,
      ratio,
      message,
      result
    }).catch(() => {});

    if (phase === 'prepare') {
      showToast('Đang kết nối luồng YouTube gốc...', 'info', null, 0);
    } else if (phase === 'download') {
      const pct = ratio != null ? Math.round(ratio * 100) : null;
      const text = `Đang tải xuống... ${pct !== null ? pct + '%' : ''}`;
      showToast(text, 'info', ratio, 0);
    } else if (phase === 'mux') {
      showToast('Đang đóng gói file MP4...', 'info', 1, 0);
    } else if (phase === 'done') {
      showToast('✓ Tải thành công! File đã lưu vào thư mục Downloads.', 'success', null, 4000);
      currentActiveJob = null;
      if (activeModal) closeModal();

      // Record to history
      const { title } = getPageMetadata();
      chrome.runtime.sendMessage({
        action: 'RECORD_HISTORY',
        record: {
          title: result?.title || title,
          videoId: data.videoId,
          filename: result?.filename || 'video.mp4',
          quality: result?.quality || 'MP4',
          type: result?.type || 'video'
        }
      }).catch(() => {});
    } else if (phase === 'error') {
      showToast(message || 'Lỗi tải video từ YouTube.', 'warning', null, 4000);
      currentActiveJob = null;
    }
  });

  /**
   * Start in-page direct download
   */
  function triggerInPageDownload(videoId, mode = 'video', height = 720, container = 'mp4') {
    const vid = videoId || getCurrentVideoId();
    if (!vid) {
      showToast('Không xác định được video ID.', 'warning');
      return;
    }

    const jobId = 'ytdl_' + Date.now();
    currentActiveJob = { jobId, videoId: vid, mode, height, container };

    showToast('Đang khởi tạo tiến trình tải...', 'info', 0, 0);

    document.dispatchEvent(new CustomEvent('ytdl:start', {
      detail: JSON.stringify({
        jobId,
        videoId: vid,
        mode,
        height: height ? Number(height) : null,
        container
      })
    }));
  }

  /**
   * Handle messages from popup or background
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'GET_PAGE_INFO') {
      const videoId = getCurrentVideoId();
      const meta = getPageMetadata();
      sendResponse({ success: true, videoId, ...meta });
      return;
    }

    if (message.action === 'TRIGGER_INPAGE_DOWNLOAD') {
      const { videoId, mode, height, container } = message;
      triggerInPageDownload(videoId, mode, height, container);
      sendResponse({ success: true });
      return;
    }
  });

  /**
   * Inject "Tải video" button into YouTube action bar (Watch & Shorts)
   */
  function tryInjectButton() {
    const videoId = getCurrentVideoId();
    if (!videoId) return;

    if (videoId !== currentVideoId) {
      currentVideoId = videoId;
      if (activeModal) closeModal();
    }

    const existingBtn = document.getElementById('yt-dl-injected-btn');
    if (existingBtn) {
      if (existingBtn.getAttribute('data-video-id') === videoId) return;
      existingBtn.remove();
    }

    // Try finding action bars (Watch page & Shorts)
    const targetSelectors = [
      'ytd-watch-metadata #actions #top-level-buttons-computed',
      '#top-level-buttons-computed',
      '#actions-inner #top-level-buttons-computed',
      'ytd-reel-player-overlay-renderer #actions',
      'ytd-reel-video-renderer[is-active] #actions',
      'ytd-menu-renderer #top-level-buttons-computed'
    ];

    let targetEl = null;
    for (const sel of targetSelectors) {
      const el = document.querySelector(sel);
      if (el && el.isConnected) {
        targetEl = el;
        break;
      }
    }

    if (!targetEl) return;

    const btn = document.createElement('button');
    btn.id = 'yt-dl-injected-btn';
    btn.className = 'yt-dl-injected-btn';
    btn.setAttribute('data-video-id', videoId);
    btn.setAttribute('type', 'button');
    btn.innerHTML = `${SVG_DOWNLOAD_ICON}<span>Tải video</span>`;

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openDownloadModal(videoId);
    });

    targetEl.appendChild(btn);
  }

  /**
   * Open Download Modal Instantly
   */
  function openDownloadModal(videoId) {
    if (activeModal) closeModal();

    const { title, author } = getPageMetadata();
    const thumbUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const overlay = document.createElement('div');
    overlay.className = 'yt-dl-modal-overlay';
    overlay.id = 'yt-dl-modal-overlay';

    overlay.innerHTML = `
      <div class="yt-dl-modal" id="yt-dl-modal">
        <div class="yt-dl-modal-header">
          <div class="yt-dl-modal-title">
            ${SVG_DOWNLOAD_ICON}
            <span>Tải Video Trực Tiếp (100% Về Máy • Không Chuyển Trang)</span>
          </div>
          <button class="yt-dl-close-btn" id="yt-dl-modal-close" title="Đóng">
            ${SVG_CLOSE_ICON}
          </button>
        </div>

        <div class="yt-dl-video-info-preview">
          <img src="${thumbUrl}" class="yt-dl-thumb-img" alt="Thumbnail" />
          <div class="yt-dl-video-details">
            <div class="yt-dl-vtitle" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
            <div class="yt-dl-vmeta">
              <span>👤 ${escapeHtml(author)}</span>
              <span>⚡ ID: ${videoId}</span>
            </div>
          </div>
        </div>

        <div class="yt-dl-tabs">
          <button class="yt-dl-tab active" data-tab="video">🎬 Video (MP4)</button>
          <button class="yt-dl-tab" data-tab="audio">🎵 Nhạc gốc (M4A)</button>
          <button class="yt-dl-tab" data-tab="thumb">🖼️ Ảnh bìa</button>
        </div>

        <div class="yt-dl-tab-content" id="yt-dl-tab-body">
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    activeModal = overlay;

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.getElementById('yt-dl-modal-close').addEventListener('click', closeModal);

    const tabs = overlay.querySelectorAll('.yt-dl-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        renderTab(tab.getAttribute('data-tab'), videoId, title);
      });
    });

    renderTab('video', videoId, title);
  }

  function closeModal() {
    if (activeModal) {
      activeModal.remove();
      activeModal = null;
    }
  }

  /**
   * Render Tab Content
   */
  function renderTab(tabName, videoId, title) {
    const container = document.getElementById('yt-dl-tab-body');
    if (!container) return;

    // 1. VIDEO TAB
    if (tabName === 'video') {
      const formats = [
        { height: 1080, label: 'MP4 1080p Full HD', badge: 'Full HD', badgeColor: '#ef4444', desc: 'Chất lượng cao nhất, cực kỳ sắc nét' },
        { height: 720, label: 'MP4 720p HD', badge: 'HD 720p', badgeColor: '#0284c7', desc: 'Độ phân giải chuẩn HD sắc nét, âm thanh đầy đủ' },
        { height: 480, label: 'MP4 480p SD', badge: 'SD', badgeColor: '#a855f7', desc: 'Dung lượng nhẹ, phù hợp máy cấu hình vừa' },
        { height: 360, label: 'MP4 360p', badge: 'Nhanh nhất', badgeColor: '#22c55e', desc: 'Tải nhanh nhất, tiết kiệm dữ liệu' }
      ];

      let html = '<div class="yt-dl-grid">';
      formats.forEach((f) => {
        html += `
          <div class="yt-dl-item-card">
            <div class="yt-dl-item-left">
              <div class="yt-dl-item-name">${f.label} <span class="yt-dl-item-badge" style="background: ${f.badgeColor}33; color: ${f.badgeColor};">${f.badge}</span></div>
              <div class="yt-dl-item-desc">${f.desc}</div>
            </div>
            <button class="yt-dl-action-btn" data-height="${f.height}">Tải về</button>
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;

      container.querySelectorAll('.yt-dl-action-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const height = parseInt(btn.getAttribute('data-height'), 10);
          btn.innerHTML = 'Đang tải...';
          btn.disabled = true;
          triggerInPageDownload(videoId, 'video', height, 'mp4');
        });
      });
    }

    // 2. AUDIO TAB
    if (tabName === 'audio') {
      const audioOptions = [
        {
          mode: 'audio',
          container: 'm4a',
          label: 'Nhạc gốc M4A (128kbps AAC)',
          badge: 'Gốc 128k',
          badgeColor: '#4ade80',
          desc: 'Âm thanh gốc từ YouTube, tương thích mọi thiết bị'
        },
        {
          mode: 'audio',
          container: 'opus',
          label: 'Âm thanh Opus (160kbps WebM)',
          badge: 'Opus 160k',
          badgeColor: '#c084fc',
          desc: 'Bitrate cao nhất, chất lượng âm thanh trung thực'
        }
      ];

      let html = '<div class="yt-dl-grid">';
      audioOptions.forEach((opt) => {
        html += `
          <div class="yt-dl-item-card">
            <div class="yt-dl-item-left">
              <div class="yt-dl-item-name">${opt.label} <span class="yt-dl-item-badge" style="background: ${opt.badgeColor}33; color: ${opt.badgeColor};">${opt.badge}</span></div>
              <div class="yt-dl-item-desc">${opt.desc}</div>
            </div>
            <button class="yt-dl-action-btn" data-container="${opt.container}">Tải nhạc</button>
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;

      container.querySelectorAll('.yt-dl-action-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const containerType = btn.getAttribute('data-container');
          btn.innerHTML = 'Đang tải...';
          btn.disabled = true;
          triggerInPageDownload(videoId, 'audio', null, containerType);
        });
      });
    }

    // 3. THUMBNAIL TAB
    if (tabName === 'thumb') {
      const thumbs = YTHelpers.getThumbnailUrls(videoId);
      let html = '<div class="yt-dl-grid">';
      thumbs.forEach((t) => {
        html += `
          <div class="yt-dl-item-card">
            <div class="yt-dl-item-left">
              <div class="yt-dl-item-name">${t.quality}</div>
              <div class="yt-dl-item-desc">${t.resolution} - Ảnh JPG sắc nét</div>
            </div>
            <button class="yt-dl-action-btn secondary" data-url="${t.url}" data-filename="${escapeHtml(YTHelpers.sanitizeFilename(title))}_${t.name}">Tải ảnh</button>
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;

      container.querySelectorAll('.yt-dl-action-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const url = btn.getAttribute('data-url');
          const filename = btn.getAttribute('data-filename');
          showToast('Đang tải ảnh bìa...', 'info', null, 2000);
          chrome.runtime.sendMessage({
            action: 'START_DOWNLOAD',
            url,
            filename,
            title,
            videoId,
            quality: 'Ảnh bìa',
            type: 'thumbnail'
          });
        });
      });
    }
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

  // Monitor SPA navigation
  window.addEventListener('yt-navigate-finish', tryInjectButton);
  window.addEventListener('popstate', tryInjectButton);
  window.addEventListener('load', tryInjectButton);
  setInterval(tryInjectButton, 1000);

  tryInjectButton();
})();
