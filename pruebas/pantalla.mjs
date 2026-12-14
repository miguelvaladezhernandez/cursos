import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from './servidor.mjs';
import { execFileSync } from 'node:child_process';

const root = path.resolve('.');
const inventory = JSON.parse(await fs.readFile('pruebas/inventario.json', 'utf8'));
const verified = new Set();
const item = (key) => {
  const entry = inventory.find((candidate) => candidate.clave === key);
  assert.ok(entry, `Falta la clave ${key} en el inventario`);
  return entry;
};
async function check(key, test) {
  const entry = item(key);
  try {
    await test();
    verified.add(key);
  } catch (error) {
    throw new Error(`${entry.numero} ${entry.nombre}: ${error.message}`, { cause: error });
  }
}
const isVisible = async (locator) => assert.equal(await locator.isVisible(), true, 'elemento no visible');
const hasText = async (locator, text) => assert.ok((await locator.innerText()).includes(text), `no aparece ${JSON.stringify(text)}`);
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'mvh-biblioteca-'));
let browser;
let server;
try {
  for (const name of ['index.html', 'examen-completo-de-lenguajes.html', 'assets']) {
    await fs.cp(path.join(root, name), path.join(fixture, name), { recursive: true });
  }
  if (process.env.MVH_DEMUESTRA_FALLO === '1') {
    const indexPath = path.join(fixture, 'index.html');
    const html = await fs.readFile(indexPath, 'utf8');
    await fs.writeFile(indexPath, html.replace(/<a class="partner-link"[\s\S]*?<\/a>/, ''));
  }
  await fs.writeFile(path.join(fixture, 'matematicas.html'), '<!doctype html><title>Matemáticas</title><h1>Curso de matemáticas</h1>');
  await fs.writeFile(path.join(fixture, 'historia de méxico.html'), '<!doctype html><title>Historia</title><h1>Curso de historia</h1>');
  execFileSync(process.execPath, [path.join(root, 'pruebas/preparar-publicacion.mjs')], { cwd: fixture });
  const preparedCatalog = JSON.parse(await fs.readFile(path.join(fixture, 'publicacion/catalogo.json'), 'utf8'));
  for (const name of ['index.html', 'examen-completo-de-lenguajes.html', 'matematicas.html', 'historia de méxico.html']) {
    assert.ok(preparedCatalog.some((entry) => entry.name === name && entry.type === 'file'), `No se incluyó ${name} en el catálogo publicado`);
    await fs.access(path.join(fixture, 'publicacion', name));
  }
  const publishedServer = createServer(path.join(fixture, 'publicacion'));
  await new Promise((resolve) => publishedServer.listen(0, '127.0.0.1', resolve));
  try {
    const deployedCatalog = await (await fetch(`http://127.0.0.1:${publishedServer.address().port}/catalogo.json`)).json();
    assert.deepEqual(deployedCatalog, preparedCatalog);
  } finally {
    await new Promise((resolve) => publishedServer.close(resolve));
  }
  server = createServer(fixture);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  let resumeCatalog;
  const catalogGate = new Promise((resolve) => { resumeCatalog = resolve; });
  await page.route('**/catalogo.json', async (route) => { await catalogGate; await route.continue(); }, { times: 1 });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await check('loading', () => hasText(page.locator('#status'), 'Cargando cursos...'));
  resumeCatalog();
  await page.getByRole('link', { name: 'Abrir Examen completo de lenguajes' }).waitFor();
  await check('brand', async () => { await hasText(page.locator('.brand'), 'Mis cursos'); await hasText(page.locator('.brand'), 'MVH'); });
  await check('partner', async () => { const link = page.getByRole('link', { name: /Cursos MV²/ }); await isVisible(link); assert.equal(await link.getAttribute('href'), 'https://cursos.mv2games.com/'); });
  await check('library-title', () => isVisible(page.getByRole('heading', { name: 'Cursos y exámenes' })));
  await check('library-intro', () => isVisible(page.getByText('Elige un tema y empieza a explorar.')));
  await check('footer', () => hasText(page.locator('footer'), 'Hecho para aprender'));
  await check('catalog', async () => {
    const names = await page.locator('.course-card h2').allTextContents();
    assert.deepEqual(names, ['Examen completo de lenguajes', 'Historia de méxico', 'Matematicas']);
    assert.equal(await page.locator('.card-art[class*=\"art-palette-\"]').count(), 3);
    const data = await (await fetch(`${base}/catalogo.json`)).json();
    for (const name of ['examen-completo-de-lenguajes.html', 'historia de méxico.html', 'matematicas.html']) assert.ok(data.some((entry) => entry.name === name && entry.type === 'file'));
  });
  const historyCover = await page.locator('.course-card').filter({ hasText: 'Historia de méxico' }).locator('.card-art').getAttribute('class');
  await check('search', async () => { await page.getByLabel('Buscar curso o examen').fill('MÉXICO'); assert.deepEqual(await page.locator('.course-card h2').allTextContents(), ['Historia de méxico']); });
  await check('automatic-cover', async () => { const cover = page.locator('.course-card').locator('.card-art'); await isVisible(cover); assert.equal(await cover.getAttribute('class'), historyCover, 'la portada cambió al buscar'); assert.match(historyCover, /art-palette-\d/); assert.match(historyCover, /art-pattern-\d/); });
  await check('open', async () => { const link = page.getByRole('link', { name: 'Abrir Historia de méxico' }); await isVisible(link); await link.click(); await isVisible(page.getByRole('heading', { name: 'Curso de historia' })); assert.equal((await fetch(page.url())).status, 200); });
  await page.goto(base);
  await page.getByRole('link', { name: 'Abrir Historia de méxico' }).waitFor();
  assert.equal(await page.locator('.course-card').filter({ hasText: 'Historia de méxico' }).locator('.card-art').getAttribute('class'), historyCover, 'la portada cambió al recargar');
  await page.getByLabel('Buscar curso o examen').fill('no existe');
  await check('empty-search', () => hasText(page.locator('#status'), 'Sin resultados para esta búsqueda.'));
  await page.getByLabel('Buscar curso o examen').fill('');
  await fs.writeFile(path.join(fixture, 'geografia.html'), '<h1>Curso de geografía nuevo</h1>');
  execFileSync(process.execPath, [path.join(root, 'pruebas/preparar-publicacion.mjs')], { cwd: fixture });
  const updatedCatalog = JSON.parse(await fs.readFile(path.join(fixture, 'publicacion/catalogo.json'), 'utf8'));
  assert.ok(updatedCatalog.some((entry) => entry.name === 'geografia.html'));
  assert.equal(await fs.readFile(path.join(fixture, 'publicacion/geografia.html'), 'utf8'), '<h1>Curso de geografía nuevo</h1>');
  await page.reload();
  await page.getByRole('link', { name: 'Abrir Geografia' }).waitFor();
  assert.match(await page.locator('.course-card').filter({ hasText: 'Geografia' }).locator('.card-art').getAttribute('class'), /art-palette-\d.*art-pattern-\d/);
  assert.ok((await (await fetch(`${base}/catalogo.json`)).json()).some((entry) => entry.name === 'geografia.html'));
  await page.getByRole('link', { name: 'Abrir Geografia' }).click();
  await isVisible(page.getByRole('heading', { name: 'Curso de geografía nuevo' }));
  await page.route('**/catalogo.json', (route) => route.abort(), { times: 1 });
  await page.goto(base);
  await check('error', () => hasText(page.locator('#status'), 'No se pudieron cargar los cursos. Revisa tu conexión e inténtalo de nuevo.'));
  await page.getByLabel('Buscar curso o examen').fill('algo');
  assert.ok((await page.locator('#status').innerText()).includes('No se pudieron cargar'));
  await check('retry-catalog', async () => { await page.getByRole('button', { name: 'Volver a intentar' }).click(); await page.getByLabel('Buscar curso o examen').fill(''); await page.getByRole('link', { name: 'Abrir Geografia' }).waitFor(); });
  for (const name of ['examen-completo-de-lenguajes.html', 'matematicas.html', 'historia de méxico.html', 'geografia.html']) await fs.unlink(path.join(fixture, name));
  await page.reload();
  await check('empty-catalog', async () => { await page.getByText('Todavía no hay cursos ni exámenes.').waitFor(); await isVisible(page.getByText('Todavía no hay cursos ni exámenes.')); });
  await fs.copyFile(path.join(root, 'examen-completo-de-lenguajes.html'), path.join(fixture, 'examen-completo-de-lenguajes.html'));
  const noJs = await browser.newPage({ javaScriptEnabled: false });
  await noJs.goto(`${base}/examen-completo-de-lenguajes.html`);
  await check('preview-warning', () => isVisible(noJs.getByText('¿Abres este archivo desde iPhone (WhatsApp o Archivos)?')));
  await noJs.close();
  await page.goto(`${base}/examen-completo-de-lenguajes.html`);
  await check('exam-title', async () => { await isVisible(page.getByRole('heading', { name: 'Examen Completo de Lenguajes' })); await isVisible(page.getByText('Evaluación integral • 20 reactivos de los 12 temas del cuaderno')); });
  await check('instructions', () => isVisible(page.getByText('Este examen contiene 20 preguntas de opción múltiple sin pistas', { exact: false })));
  for (let i = 1; i <= 12; i++) await check(`topic-${i}`, () => isVisible(page.getByText(item(`topic-${i}`).nombre, { exact: true })));
  await check('student-name', async () => { const input = page.locator('#student-name'); await isVisible(input); await input.fill('Alex'); });
  await check('start', async () => { const button = page.getByRole('button', { name: 'Iniciar examen' }); await isVisible(button); await button.click(); });
  await check('counter', () => hasText(page.locator('#q-counter'), 'Pregunta 1 de 20'));
  await check('topic', () => isVisible(page.locator('#q-topic')));
  await check('score', () => hasText(page.locator('#score-live'), 'Aciertos: 0'));
  await check('progress', () => isVisible(page.locator('.progress-wrap')));
  await check('restart', async () => { await page.getByRole('button', { name: 'Reiniciar', exact: true }).click(); await isVisible(page.getByRole('button', { name: 'Iniciar examen' })); await page.getByRole('button', { name: 'Iniciar examen' }).click(); });
  async function takeExam(correctCount, verifyQuestions = false) {
    for (let i = 1; i <= 20; i++) {
      const question = item(`question-${i}`);
      if (verifyQuestions) await check(question.clave, () => hasText(page.locator('#question-text'), question.nombre.replace(/^Pregunta \d+: /, '')));
      const options = inventory.filter((entry) => entry.clave.startsWith(`option-${i}-`));
      if (verifyQuestions) for (const option of options) await check(option.clave, () => isVisible(page.getByRole('button', { name: option.nombre.replace(/^Pregunta \d+, opción \d+: /, ''), exact: true })));
      const chosen = options.find((option) => option.correcta === (i <= correctCount));
      const label = chosen.nombre.replace(/^Pregunta \d+, opción \d+: /, '');
      await page.getByRole('button', { name: label, exact: true }).click();
      const explanation = item(`explanation-${i}`);
      if (verifyQuestions) await check(explanation.clave, () => hasText(page.locator('#feedback-box'), explanation.nombre.replace(/^Pregunta \d+, explicación: /, '')));
      if (i === 1 && correctCount === 20) {
        await check('correct-feedback', () => hasText(page.locator('#feedback-box'), 'Correcto.'));
        await check('disabled-options', async () => { for (const button of await page.locator('.option-btn').all()) assert.equal(await button.isDisabled(), true); });
        await check('next', () => isVisible(page.getByRole('button', { name: 'Siguiente', exact: true })));
      }
      if (i === 1 && correctCount === 0) await check('wrong-feedback', () => hasText(page.locator('#feedback-box'), 'Incorrecto.'));
      if (i === 20) await check('show-results', () => isVisible(page.getByRole('button', { name: 'Ver resultados' })));
      await page.locator('#next-btn').click();
    }
  }
  await takeExam(20, true);
  await check('final-score', () => hasText(page.locator('#final-score'), '20/20'));
  await check('final-percent', () => hasText(page.locator('#final-percent'), '100%'));
  await check('perfect', () => hasText(page.locator('#result-title'), 'Calificación perfecta'));
  await check('result-name', () => hasText(page.locator('#result-title'), 'Alex'));
  await check('review', async () => { await hasText(page.locator('#review-list'), 'Revisión de reactivos:'); assert.equal(await page.locator('.review-item').count(), 20); await hasText(page.locator('.review-item').first(), 'Respuesta seleccionada:'); });
  await check('retry-exam', async () => { await page.getByRole('button', { name: 'Volver a presentar' }).click(); await isVisible(page.getByRole('button', { name: 'Iniciar examen' })); });
  for (const [score, key, text] of [[16, 'excellent', 'Excelente resultado'], [12, 'good', 'Buen resultado'], [0, 'review-needed', 'Necesitas repasar']]) {
    await page.getByRole('button', { name: 'Iniciar examen' }).click(); await takeExam(score); await check(key, () => hasText(page.locator('#result-title'), text));
    assert.equal(await page.locator('#final-score').innerText(), `${score}/20`);
    assert.equal(await page.locator('#final-percent').innerText(), `${score * 5}%`);
    if (score === 0) await hasText(page.locator('.review-item').first(), 'Respuesta correcta:');
    await page.getByRole('button', { name: 'Volver a presentar' }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base); await page.getByRole('link', { name: 'Abrir Examen completo de lenguajes' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Desbordamiento horizontal en celular');
  assert.equal(verified.size, inventory.length, `Faltan por verificar: ${inventory.filter((entry) => !verified.has(entry.clave)).map((entry) => `${entry.numero} ${entry.nombre}`).join(', ')}`);
  console.log(`Pantalla y servidor local: ${verified.size} de ${inventory.length} elementos verificados.`);
  console.log('Catálogo: nombres, orden, búsqueda, enlace, archivo agregado, carga, vacío, error y reintento verificados.');
  console.log('Examen: 20 preguntas y opciones, cuatro rangos de resultado y reinicio verificados.');
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await fs.rm(fixture, { recursive: true, force: true });
}
