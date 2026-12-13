// Shared by the hall and the six games with online leaderboards.
const Family = (() => {
  const headers = {apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY};
  async function read(params) {
    const response = await fetch(SCORE_API + '?' + new URLSearchParams(params),
      {headers, cache: 'no-store', signal: AbortSignal.timeout?.(15000)});
    if (!response.ok) throw Error('读取失败 ' + response.status);
    return response.json();
  }

  // Existing scores also identify players who joined before cloud registration.
  const roster = new Set();
  let lastId = 0;
  async function names() {
    while (true) {
      const rows = await read({select:'id,player', order:'id.asc', id:'gt.'+lastId, limit:500});
      for (const {player} of rows) {
        const name = typeof player === 'string' && player.trim();
        if (name && Array.from(name).length <= 10) roster.add(name);
      }
      if (rows.length) lastId = Math.max(lastId,rows[rows.length-1].id);
      if (rows.length < 500) return [...roster];
    }
  }

  async function register(player) {
    // Reserved namespace outside all leaderboard game IDs. Never modify past scores.
    const response = await fetch(SCORE_API, {
      method:'POST', signal:AbortSignal.timeout?.(15000),
      headers:{...headers, 'Content-Type':'application/json', Prefer:'return=minimal'},
      body:JSON.stringify({game:'family_roster_v1', player, score:0, duration:0, result:'玩家登记'})
    });
    if (!response.ok) throw Error('登记失败 ' + response.status);
  }

  function historyButton(title) {
    const open = document.createElement('button');
    open.textContent = '查看其他玩家 / 全部历史';
    open.style.cssText = 'font:600 14px sans-serif;padding:9px;margin:6px 0;border:1px solid #89abc0;border-radius:12px;background:#effaff;color:#164763;width:auto;height:auto;position:static';
    title.before(open);
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'margin:auto;width:min(440px,92vw);max-height:85dvh;overflow:auto;touch-action:pan-y;border:none;border-radius:18px;padding:16px;background:white;color:#20344b;font:16px/1.6 sans-serif;box-shadow:0 8px 60px #14253866';
    dialog.innerHTML = '<button style="float:right">关闭</button><strong>本游戏历史成绩</strong><p><select aria-label="历史成绩玩家"></select></p><div role="status"></div><button hidden>加载更早记录</button>';
    const [close, more] = dialog.querySelectorAll('button');
    const select = dialog.querySelector('select'), list = dialog.querySelector('div');
    for (const el of [close,more,select]) el.style.cssText = 'position:static;background:#e3f4ff;color:#174667;border:none;border-radius:10px;padding:10px;font:600 16px sans-serif;width:auto;height:auto;margin:0';
    document.body.append(dialog);
    close.onclick = () => dialog.close();
    let serial = 0, cursor, game;
    async function load(reset) {
      const request = ++serial;
      if (reset) {
        cursor = null;
        list.replaceChildren();
      }
      more.hidden = true;
      const status = document.createElement('p');
      status.textContent = '正在查询…';
      list.append(status);
      try {
        const params = {select:'id,score,result,created_at',game:'eq.'+game,
          player:'eq.'+select.value,order:'id.desc',limit:21};
        if (cursor) params.id = 'lt.'+cursor;
        const rows = await read(params);
        if (request !== serial) return;
        status.remove();
        if (!rows.length && reset) list.textContent = '该玩家暂无上传成绩';
        for (const row of rows.slice(0,20)) {
          const line = document.createElement('div');
          line.style.cssText = 'text-align:left;padding:9px 0;border-top:1px solid #dae5ed;overflow-wrap:anywhere';
          line.textContent = new Date(row.created_at).toLocaleString('zh-CN')+' · '+(row.result || row.score+' 分');
          list.append(line);
          cursor = row.id;
        }
        more.hidden = rows.length <= 20;
        more.textContent = '加载更早记录';
      } catch {
        if (request !== serial) return;
        status.remove();
        more.hidden = false;
        more.textContent = '读取失败，点此重试';
      }
    }
    more.onclick = () => load(!cursor);
    select.onchange = () => load(true);
    let generation = 0;
    open.onclick = async () => {
      const instance = ++generation;
      game = typeof leaderboardGameId === 'function' ? leaderboardGameId() : GAME_ID;
      dialog.showModal();
      select.replaceChildren(new Option(currentPlayer,currentPlayer));
      load(true);
      try {
        const players = await names();
        if (instance !== generation) return;
        for (const name of new Set(['爸爸','米宝','婠婠',...players])) {
          if (name !== currentPlayer) select.add(new Option(name,name));
        }
      } catch { const failure = new Option('名单加载失败，请重新打开'); failure.disabled = true; select.add(failure); }
    };
  }
  const title = document.getElementById('myScoresTitle');
  if (title) historyButton(title);
  return {names,register};
})();
