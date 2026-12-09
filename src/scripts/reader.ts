interface LightboxSlide {
  src: string;
  caption: string;
}

function setupInlineImageLightbox(reader: HTMLElement, body: HTMLElement) {
  const triggerButtons = Array.from(body.querySelectorAll<HTMLElement>('[data-lightbox-trigger]'));
  const standaloneImages = Array.from(body.querySelectorAll<HTMLImageElement>('img')).filter(
    img => !img.closest('a') && !img.closest('[data-lightbox-trigger]') && !img.closest('[data-gallery]'),
  );
  if (!triggerButtons.length && !standaloneImages.length) return;

  const dialog = document.createElement('dialog');
  dialog.className = 'reader-inline-lightbox';
  dialog.setAttribute('aria-label', 'Image viewer');

  const frame = document.createElement('div');
  frame.className = 'reader-inline-lightbox-frame';

  const bar = document.createElement('div');
  bar.className = 'reader-inline-lightbox-bar';

  const caption = document.createElement('span');
  caption.className = 'reader-inline-lightbox-caption';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'reader-inline-lightbox-close';
  closeButton.setAttribute('aria-label', 'Close image viewer');
  closeButton.textContent = '×';
  closeButton.addEventListener('click', () => dialog.close());

  bar.append(caption, closeButton);

  const stage = document.createElement('div');
  stage.className = 'reader-inline-lightbox-stage';

  const prevButton = document.createElement('button');
  prevButton.type = 'button';
  prevButton.className = 'reader-inline-lightbox-nav reader-inline-lightbox-prev';
  prevButton.setAttribute('aria-label', 'Previous image');
  prevButton.textContent = '‹';

  const nextButton = document.createElement('button');
  nextButton.type = 'button';
  nextButton.className = 'reader-inline-lightbox-nav reader-inline-lightbox-next';
  nextButton.setAttribute('aria-label', 'Next image');
  nextButton.textContent = '›';

  const fullImg = document.createElement('img');
  stage.append(prevButton, fullImg, nextButton);
  frame.append(bar, stage);
  dialog.append(frame);
  reader.append(dialog);

  let currentSlides: LightboxSlide[] = [];
  let activeIndex = 0;

  const renderSlide = (nextIndex: number) => {
    if (!currentSlides.length) return;
    activeIndex = ((nextIndex % currentSlides.length) + currentSlides.length) % currentSlides.length;
    const slide = currentSlides[activeIndex];
    fullImg.src = slide.src;
    fullImg.alt = slide.caption || 'Image preview';
    const counter = currentSlides.length > 1 ? ` (${activeIndex + 1} / ${currentSlides.length})` : '';
    caption.textContent = `${slide.caption || 'Image preview'}${counter}`;
    const showNav = currentSlides.length > 1;
    prevButton.hidden = !showNav;
    nextButton.hidden = !showNav;
  };

  prevButton.addEventListener('click', () => renderSlide(activeIndex - 1));
  nextButton.addEventListener('click', () => renderSlide(activeIndex + 1));

  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('keydown', event => {
    if (currentSlides.length <= 1) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      renderSlide(activeIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      renderSlide(activeIndex + 1);
    }
  });

  const openSlides = (slides: LightboxSlide[], startIndex = 0) => {
    currentSlides = slides;
    renderSlide(startIndex);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  };

  // Deduplicate group slides by src while preserving order
  const groups = new Map<string, LightboxSlide[]>();
  triggerButtons.forEach(btn => {
    const groupId = btn.dataset.lightboxGroup || 'default';
    const src = btn.dataset.lightboxSrc || '';
    const cap = btn.dataset.lightboxCaption || '';
    if (!src) return;
    const list = groups.get(groupId) || [];
    if (!list.some(item => item.src === src)) {
      list.push({ src, caption: cap });
    }
    groups.set(groupId, list);
  });

  triggerButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.lightboxGroup || 'default';
      const src = btn.dataset.lightboxSrc || '';
      const slides = groups.get(groupId) || (src ? [{ src, caption: btn.dataset.lightboxCaption || '' }] : []);
      const idx = Math.max(0, slides.findIndex(item => item.src === src));
      if (slides.length) openSlides(slides, idx);
    });
  });

  standaloneImages.forEach(img => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', img.alt ? `Enlarge image: ${img.alt}` : 'Enlarge inline image');
    const openStandalone = () =>
      openSlides([{ src: img.currentSrc || img.src, caption: img.title || img.alt || 'Image preview' }], 0);
    img.addEventListener('click', openStandalone);
    img.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openStandalone();
      }
    });
  });
}

function initializeReaders() {
  document.querySelectorAll<HTMLElement>('[data-reader]').forEach(reader => {
    if (reader.dataset.readerInitialized) return;
    reader.dataset.readerInitialized = 'true';

    const sidebar = reader.querySelector<HTMLDetailsElement>('[data-reader-sidebar]');
    if (sidebar) {
      const mobile = window.matchMedia('(max-width: 760px)');
      const setSidebarForViewport = () => { sidebar.open = !mobile.matches; };
      setSidebarForViewport();
      mobile.addEventListener('change', setSidebarForViewport);
    }

    const body = reader.querySelector<HTMLElement>('[data-reader-body]');
    if (body) setupInlineImageLightbox(reader, body);
    const contents = reader.querySelector<HTMLElement>('[data-reader-toc]');
    const list = reader.querySelector<HTMLOListElement>('[data-reader-toc-list]');
    const rail = reader.querySelector<HTMLElement>('[data-reader-rail]');
    if (!body || !contents || !list) return;

    const headings = Array.from(body.querySelectorAll<HTMLHeadingElement>('h2, h3, h4')).filter(
      heading => heading.textContent?.trim() && !heading.closest('.block-doc-card, .block-card'),
    );
    const headingSet = new Set<Element>(headings);
    const usedIds = new Set(Array.from(document.querySelectorAll<HTMLElement>('[id]')).filter(element => !headingSet.has(element)).map(element => element.id));
    const links: HTMLAnchorElement[] = [];
    headings.forEach((heading, index) => {
      const text = heading.textContent!.trim();
      const slug = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
      const base = heading.id || `reader-section-${slug || index + 1}`;
      let id = base;
      let suffix = 2;
      while (usedIds.has(id)) id = `${base}-${suffix++}`;
      usedIds.add(id);
      heading.id = id;

      const item = document.createElement('li');
      item.className = `reader-toc-level-${heading.tagName.slice(1)}`;
      const link = document.createElement('a');
      link.href = `#${encodeURIComponent(id)}`;
      link.textContent = text;
      item.append(link);
      list.append(item);
      links.push(link);
    });

    contents.hidden = headings.length === 0;
    if (!headings.length && rail?.dataset.readerStatic !== 'true') {
      rail?.setAttribute('hidden', '');
      reader.classList.add('reader-layout--without-rail');
    }

    const markCurrentHeading = () => {
      links.forEach(link => {
        if (link.hash === window.location.hash) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    markCurrentHeading();
    window.addEventListener('hashchange', markCurrentHeading);
    if (window.location.hash) {
      try {
        const initial = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        if (initial && body.contains(initial)) initial.scrollIntoView({ block: 'start' });
      } catch { /* A malformed URL fragment must not interrupt article navigation. */ }
    }
  });
}

initializeReaders();
document.addEventListener('astro:page-load', initializeReaders);
