(() => {
  const catalogUrl = './catalogo.json';
  const search = document.getElementById('search');
  const status = document.getElementById('status');
  const retry = document.getElementById('retry');
  const grid = document.getElementById('courses');
  let courses = [];
  let loaded = false;

  function titleFromFilename(filename) {
    const title = filename.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return title ? title.charAt(0).toLocaleUpperCase('es') + title.slice(1) : filename;
  }

  function normalize(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  }

  function render() {
    if (!loaded) return;
    const query = normalize(search.value.trim());
    const filtered = courses.filter((course) => normalize(course.title).includes(query));
    grid.replaceChildren();
    for (const course of filtered) {
      let hash = 0;
      for (const character of course.filename) {
        hash = (Math.imul(hash, 31) + character.codePointAt(0)) >>> 0;
      }
      const card = document.createElement('article');
      card.className = 'course-card';
      const image = document.createElement('div');
      image.className = 'card-art';
      image.classList.add(`art-palette-${hash % 6}`, `art-pattern-${(hash >>> 4) % 3}`);
      image.setAttribute('aria-hidden', 'true');
      const body = document.createElement('div');
      body.className = 'card-body';
      const title = document.createElement('h2');
      title.textContent = course.title;
      const link = document.createElement('a');
      link.className = 'open-course';
      link.href = './' + encodeURIComponent(course.filename);
      link.textContent = 'Abrir';
      link.setAttribute('aria-label', `Abrir ${course.title}`);
      body.append(title, link);
      card.append(image, body);
      grid.append(card);
    }
    status.textContent = filtered.length ? '' : (query ? 'Sin resultados para esta búsqueda.' : 'Todavía no hay cursos ni exámenes.');
  }

  async function loadCourses() {
    loaded = false;
    status.textContent = 'Cargando cursos...';
    retry.hidden = true;
    grid.replaceChildren();
    try {
      const response = await fetch(catalogUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const entries = await response.json();
      if (!Array.isArray(entries)) throw new Error('Respuesta de catálogo no válida');
      courses = entries
        .filter((entry) => entry.type === 'file' && /\.html?$/i.test(entry.name) && entry.name.toLowerCase() !== 'index.html' && entry.name.toLowerCase() !== 'index.htm')
        .map((entry) => ({ filename: entry.name, title: titleFromFilename(entry.name) }))
        .sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base', numeric: true }));
      loaded = true;
      render();
    } catch (error) {
      courses = [];
      status.textContent = 'No se pudieron cargar los cursos. Revisa tu conexión e inténtalo de nuevo.';
      retry.hidden = false;
    }
  }

  search.addEventListener('input', render);
  retry.addEventListener('click', loadCourses);
  loadCourses();
})();
