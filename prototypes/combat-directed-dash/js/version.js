const GAME_BUILD=Object.freeze({"version": "1.1.0-combat-directed-dash.1", "build": "COMBAT-DIRECTED-DASH-20261129-01", "status": "prototype", "date": "2026-11-29", "baseCommit": "c09153a69c1fde92c1c6a8089bb7026c12c7bc1c", "baseline": "arch062/", "notes": "Изолированный прототип: рывок B начинается в тот же тик, направление — отклонённый левый стик, иначе последний прицел; вектор фиксируется на фазу движения."});
const buildInfo=document.getElementById("build-info");
if(buildInfo)buildInfo.textContent=GAME_BUILD.version+" · "+GAME_BUILD.build;
document.title="Пепельный крестовый поход · "+GAME_BUILD.version;
