import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

test('la page pointe des scripts et styles versionnés, qui sont servis', async () => {
    const srv = await startServer();
    try {
        const html = await (await fetch(srv.url)).text();
        const entry = html.match(/src="(\/static\/([0-9a-f]{10})\/js\/client\.js)"/);
        assert.ok(entry, 'client.js versionné');
        const version = entry[2];
        assert.match(html, new RegExp(`href="/static/${version}/css/style\\.css"`));
        // Les imports relatifs de client.js héritent du même préfixe
        for (const path of ['js/client.js', 'js/render.js', 'js/dom.js', 'css/style.css']) {
            assert.equal((await fetch(`${srv.url}/static/${version}/${path}`)).status, 200, path);
        }
    } finally {
        await srv.stop();
    }
});
