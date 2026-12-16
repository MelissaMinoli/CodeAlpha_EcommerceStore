// Downloads one free-to-reuse photo per product from Wikimedia Commons into public/images.
// Run with:  npm run photos      (needs an internet connection)
// Products that already have a photo are skipped. Credits are saved to public/images/CREDITS.txt.
const fs = require('fs');
const path = require('path');
const db = require('./db');

const OUT = path.join(__dirname, 'public', 'images');
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const UA = { 'User-Agent': 'FernwickStudentShop/1.0 (student project)' };
const strip = h => String(h || '').replace(/<[^>]+>/g, '').trim();

// What to search for each product (change any of these if a photo looks wrong)
const TERMS = {
  'Monstera Deliciosa': 'Monstera deliciosa', 'Snake Plant': 'Sansevieria trifasciata', 'Peace Lily': 'Spathiphyllum wallisii',
  'Cactus Trio': 'potted cactus', 'Fiddle Leaf Fig': 'Ficus lyrata', 'Golden Pothos': 'Epipremnum aureum',
  'ZZ Plant': 'Zamioculcas zamiifolia', 'Aloe Vera': 'Aloe vera plant', 'Rubber Plant': 'Ficus elastica',
  'Spider Plant': 'Chlorophytum comosum', 'Hibiscus Plant': 'Hibiscus rosa-sinensis flower', 'Jasmine Climber': 'Jasminum polyanthum',
  'Mint Plant': 'Mentha spicata', 'Herb Starter Kit': 'herb garden pots', 'Marigold Seeds': 'Tagetes seeds',
  'Tomato Seeds': 'tomato seeds', 'Basil Seeds': 'basil seeds', 'Ceramic Planter, Moss': 'ceramic flower pot',
  'Terracotta Duo': 'terracotta flower pots', 'Hanging Macrame Planter': 'macrame plant hanger', 'Plastic Pot Set': 'plastic flower pots',
  'Grow Bag 5-Pack': 'grow bag gardening', 'Plant Food Pack': 'liquid plant fertilizer', 'Succulent Soil Mix': 'potting soil',
  'Organic Compost 2kg': 'compost', 'Cow Manure 1kg': 'cow manure fertilizer', 'Coco Peat Block': 'coir coco peat',
  'Seaweed Liquid Feed': 'seaweed fertilizer', 'Brass Mister': 'plant mister spray bottle', 'Copper Watering Can': 'watering can garden',
  'Terrarium Kit': 'terrarium', 'Wooden Pot Stand': 'wooden plant stand', 'Decorative Pebbles': 'white pebbles'
};

async function findPhoto(term) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '15',
    gsrsearch: `${term} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '900'
  });
  const data = await (await fetch(url, { headers: UA })).json();
  const pages = Object.values((data.query && data.query.pages) || {}).sort((a, b) => a.index - b.index);
  for (const p of pages) {
    const i = p.imageinfo && p.imageinfo[0];
    if (!i || i.mime !== 'image/jpeg' || i.width < 700 || !i.thumburl) continue;
    const meta = i.extmetadata || {};
    const license = strip(meta.LicenseShortName && meta.LicenseShortName.value);
    if (!/^(CC0|CC BY|CC BY-SA|Public domain|PD)/i.test(license)) continue;   // reuse-friendly licences only
    return { file: i.thumburl, page: i.descriptionurl, title: p.title, author: strip(meta.Artist && meta.Artist.value), license };
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const credits = [];
  for (const { name } of db.prepare('SELECT name FROM products WHERE active = 1 ORDER BY id').all()) {
    const file = path.join(OUT, slug(name) + '.jpg');
    if (fs.existsSync(file)) { console.log('skip  (already has a photo):', name); continue; }
    try {
      const hit = await findPhoto(TERMS[name] || name);
      if (!hit) { console.log('none found:', name); continue; }
      const img = await fetch(hit.file, { headers: UA });
      if (!img.ok) throw new Error('download failed (' + img.status + ')');
      fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
      credits.push(`${slug(name)}.jpg | ${hit.title} | ${hit.author} | ${hit.license} | ${hit.page}`);
      console.log('saved :', name);
    } catch (e) { console.log('error :', name, '-', e.message); }
    await new Promise(r => setTimeout(r, 500));   // be polite to the server
  }
  if (credits.length) fs.appendFileSync(path.join(OUT, 'CREDITS.txt'), credits.join('\n') + '\n');
  console.log('Done. Credits are in public/images/CREDITS.txt');
})();
