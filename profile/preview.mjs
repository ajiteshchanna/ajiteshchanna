import { startPreview } from './src/preview-server.mjs';
import { writeCards } from './src/render-cards.mjs';

await writeCards();
const { url } = await startPreview({ port: Number(process.env.PORT) || 4173 });
console.log(`Preview running at ${url}  (Ctrl+C to stop)`);
