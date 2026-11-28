const GAME_BUILD=Object.freeze({"version": "1.1.0-ranged-cultist.1", "build": "RANGED-CULTIST-20261129-01", "status": "prototype", "date": "2026-11-29", "baseCommit": "c90614ddd87f770db6d809d3680f32cde9493d52", "baseline": "arch062/", "notes": "Изолированный прототип: стрелок-культист (простые формы) и песочница с грунтами. Числа — гипотезы прототипа, не финальный баланс."});
const buildInfo=document.getElementById("build-info");
if(buildInfo)buildInfo.textContent=GAME_BUILD.version+" · "+GAME_BUILD.build+" · ПРОТОТИП";
document.title="Пепельный крестовый поход · "+GAME_BUILD.version;
