(function () {
    'use strict';

    const prefix = location.pathname.match(/^\/(?:yiju|livablecities)(?=\/|$)/)?.[0] || '';
    const details = new Map();
    let catalog;

    async function read(path) {
        const response = await fetch(prefix + path);
        if (!response.ok) throw new Error('Dossier request failed ' + response.status);
        return response.json();
    }

    async function readCatalog(path, legacy = false) {
        const index = await read(path);
        if (!Array.isArray(index?.cities) || !index.cities.length) throw new Error('Invalid dossier index');
        return { ...index, legacy };
    }

    function loadIndex() {
        if (!catalog) {
            catalog = readCatalog('/data/dossiers-index.json?v=20261229-top80')
                .catch(() => readCatalog('/data/city-decision-dossiers.json?v=20261228-top30', true))
                .catch(error => {
                    catalog = null;
                    throw error;
                });
        }
        return catalog;
    }

    async function loadCity(id) {
        const index = await loadIndex();
        const numId = Number(id);
        if (index.legacy) {
            return index.cities.find(c => c.city_id === numId || c.alias_ids?.includes(numId));
        }
        const canonicalId = index.alias_map?.[String(numId)] ??
            index.cities.find(c => c.city_id === numId)?.city_id;
        if (!canonicalId) return null;
        if (!details.has(canonicalId)) {
            details.set(canonicalId, read('/data/dossiers/' + canonicalId + '.json?v=20261229-top80-fix')
                .catch(error => {
                    details.delete(canonicalId);
                    throw error;
                }));
        }
        return details.get(canonicalId);
    }

    window.yijuDossiers = { loadIndex, loadCity };
})();
