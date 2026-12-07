const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

const COLORS = ['red', 'blue', 'black', 'green'];
const COLOR_NAMES_TR = {
  red: 'Kırmızı',
  blue: 'Mavi',
  black: 'Siyah',
  green: 'Yeşil'
};
const BOT_NAMES = ['Bot Zeynep', 'Bot Mert', 'Bot Kaan', 'Bot Elif', 'Bot Can', 'Bot Selin'];

const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function createFullDeck() {
  const deck = [];
  let idCounter = 1;
  for (let copy = 0; copy < 2; copy++) {
    for (const color of COLORS) {
      for (let num = 1; num <= 13; num++) {
        deck.push({
          id: `t_${idCounter++}`,
          color,
          number: num,
          isFalseJoker: false
        });
      }
    }
  }
  deck.push({ id: `t_${idCounter++}`, color: 'joker', number: 0, isFalseJoker: true });
  deck.push({ id: `t_${idCounter++}`, color: 'joker', number: 0, isFalseJoker: true });
  return deck;
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function resolveTile(tile, okeyTile) {
  if (!tile) return null;
  if (tile.isFalseJoker) {
    return {
      ...tile,
      effectiveColor: okeyTile.color,
      effectiveNumber: okeyTile.number,
      isOkey: false
    };
  }
  const isOkey = tile.color === okeyTile.color && tile.number === okeyTile.number;
  return {
    ...tile,
    effectiveColor: tile.color,
    effectiveNumber: tile.number,
    isOkey
  };
}

// Seri veya Grup per doğrulama ve puan hesaplama
function validateMeld(rawTiles, okeyTile) {
  if (!Array.isArray(rawTiles) || rawTiles.length < 3) {
    return { valid: false, points: 0, type: null };
  }

  const tiles = rawTiles.map(t => resolveTile(t, okeyTile));
  const wilds = tiles.filter(t => t.isOkey);
  const normals = tiles.filter(t => !t.isOkey);

  if (normals.length === 0) {
    return { valid: false, points: 0, type: null };
  }

  // 1. GRUP KONTROLÜ (Aynı sayı, farklı renkler, 3 veya 4 taş)
  if (tiles.length <= 4) {
    const targetNum = normals[0].effectiveNumber;
    const sameNumber = normals.every(t => t.effectiveNumber === targetNum);
    const uniqueColors = new Set(normals.map(t => t.effectiveColor));
    if (sameNumber && uniqueColors.size === normals.length) {
      return {
        valid: true,
        type: 'group',
        points: targetNum * tiles.length,
        number: targetNum
      };
    }
  }

  // 2. SERİ KONTROLÜ (Aynı renk, ardışık sayılar, en az 3 taş, max 13 taş)
  if (tiles.length <= 13) {
    const targetColor = normals[0].effectiveColor;
    const sameColor = normals.every(t => t.effectiveColor === targetColor);
    if (sameColor) {
      const len = tiles.length;
      // Standart 1..13 dizilimleri + 12-13-1 özel dizilimi
      const possibleStarts = [];
      for (let s = 1; s <= 14 - len; s++) {
        possibleStarts.push(s);
      }
      // 12-13-1 döngüsel bitiş kontrolü (örneğin 11-12-13-1 veya 12-13-1)
      if (len >= 3 && len <= 13) {
        const wrapStart = 14 - len + 1; // Örn len=3 => 12 (12,13,1)
        if (wrapStart >= 2 && wrapStart <= 12) {
          possibleStarts.push(wrapStart);
        }
      }

      for (const start of possibleStarts) {
        const seq = [];
        for (let i = 0; i < len; i++) {
          const val = ((start - 1 + i) % 13) + 1;
          seq.push(val);
        }
        // Sadece 1'in 13'ten sonra en sonda gelmesine izin ver (1-2-3 normal, 12-13-1 geçerli, 13-1-2 geçersiz)
        const oneIndex = seq.indexOf(1);
        if (oneIndex > 0 && oneIndex !== len - 1) continue;

        const usedNormalIds = new Set();
        let possible = true;
        let pointsSum = 0;

        for (const expectedNum of seq) {
          const found = normals.find(
            n => n.effectiveNumber === expectedNum && !usedNormalIds.has(n.id)
          );
          if (found) {
            usedNormalIds.add(found.id);
          }
          pointsSum += expectedNum;
        }

        if (possible && usedNormalIds.size === normals.length) {
          return {
            valid: true,
            type: 'run',
            points: pointsSum,
            color: targetColor,
            sequence: seq
          };
        }
      }
    }
  }

  return { valid: false, points: 0, type: null };
}

// Çift doğrulama
function validatePair(rawTiles, okeyTile) {
  if (!Array.isArray(rawTiles) || rawTiles.length !== 2) return false;
  const [a, b] = rawTiles.map(t => resolveTile(t, okeyTile));
  if (a.isOkey || b.isOkey) return true;
  return a.effectiveColor === b.effectiveColor && a.effectiveNumber === b.effectiveNumber;
}

// İşlek taş kontrolü: açılmış bir pere taş eklenebilir mi?
function canLayoffTileOnMeld(meld, rawTile, okeyTile) {
  const candidate = [...meld.tiles, rawTile];
  const res = validateMeld(candidate, okeyTile);
  if (res.valid) {
    return { valid: true, newTiles: candidate, swappedOkey: null };
  }
  // Per içinde Okey varsa ve atılan taş o Okey'in yerine geçiyorsa Okey'i geri al
  const resolved = meld.tiles.map(t => resolveTile(t, okeyTile));
  const okeyIdx = resolved.findIndex(t => t.isOkey);
  if (okeyIdx !== -1) {
    const replaced = [...meld.tiles];
    const takenOkey = replaced[okeyIdx];
    replaced[okeyIdx] = rawTile;
    const swapRes = validateMeld(replaced, okeyTile);
    if (swapRes.valid) {
      return { valid: true, newTiles: replaced, swappedOkey: takenOkey };
    }
  }
  return { valid: false };
}

function getRoom(code) {
  return rooms.get((code || '').toUpperCase().trim());
}

function createRoomState(code, hostName, hostSocketId, options = {}) {
  const turnTime = [30, 45, 60, 75].includes(Number(options.turnTime))
    ? Number(options.turnTime)
    : 30;
  const isPaired = Boolean(options.isPaired);
  const isPenalized = options.isPenalized !== undefined ? Boolean(options.isPenalized) : true;
  const isKatlamali = Boolean(options.isKatlamali);

  const seats = [
    {
      seatIndex: 0,
      id: hostSocketId,
      name: (hostName || 'Oyuncu 1').slice(0, 16),
      isBot: false,
      connected: true,
      hand: [],
      hasOpened: false,
      openType: null,
      totalScore: 0,
      roundPenalty: 0
    },
    null,
    null,
    null
  ];

  return {
    code,
    hostId: hostSocketId,
    status: 'lobby', // 'lobby' | 'playing' | 'round_end'
    settings: {
      isPaired,
      turnTime,
      isPenalized,
      isKatlamali
    },
    roundNumber: 1,
    dealerSeat: 0,
    currentTurn: 0,
    turnPhase: 'discard', // 'draw' | 'discard'
    turnDeadline: null,
    turnTimer: null,
    botTimer: null,
    gosterge: null,
    okeyTile: null,
    deck: [],
    // 4 koltuğun attığı taş yığınları (son eleman en üstteki taş)
    discardPiles: [[], [], [], []],
    openedSeries: [], // { id, ownerSeat, ownerName, tiles, points }
    openedPairs: [],  // { id, ownerSeat, ownerName, tiles }
    seriesThreshold: 101,
    pairsThreshold: 5,
    lastOpener: null,
    drewFromLeftTile: null,
    seats,
    yazboz: [], // [{ round, scores: [s0, s1, s2, s3], note }]
    chat: []
  };
}

function fillEmptySeatsWithBots(room) {
  const usedNames = new Set(room.seats.filter(Boolean).map(s => s.name));
  let botIdx = 0;
  for (let i = 0; i < 4; i++) {
    if (!room.seats[i]) {
      let bName = BOT_NAMES[botIdx % BOT_NAMES.length];
      while (usedNames.has(bName)) {
        botIdx++;
        bName = `${BOT_NAMES[botIdx % BOT_NAMES.length]} ${botIdx}`;
      }
      usedNames.add(bName);
      botIdx++;
      room.seats[i] = {
        seatIndex: i,
        id: `bot_${room.code}_${i}_${Date.now()}`,
        name: bName,
        isBot: true,
        connected: true,
        hand: [],
        hasOpened: false,
        openType: null,
        totalScore: 0,
        roundPenalty: 0
      };
    }
  }
}

function clearTimers(room) {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function startRound(room) {
  clearTimers(room);
  room.status = 'playing';
  room.seriesThreshold = 101;
  room.pairsThreshold = 5;
  room.lastOpener = null;
  room.discardPiles = [[], [], [], []];
  room.openedSeries = [];
  room.openedPairs = [];
  room.drewFromLeftTile = null;

  let deck = shuffle(createFullDeck());
  // Gösterge sahte okey olamaz
  const gostergeIndex = deck.findIndex(t => !t.isFalseJoker);
  const [gosterge] = deck.splice(gostergeIndex, 1);
  room.gosterge = gosterge;
  room.okeyTile = {
    color: gosterge.color,
    number: (gosterge.number % 13) + 1
  };

  const starterSeat = room.dealerSeat % 4;
  for (let i = 0; i < 4; i++) {
    const p = room.seats[i];
    const count = i === starterSeat ? 22 : 21;
    p.hand = deck.splice(0, count);
    p.hasOpened = false;
    p.openType = null;
    p.roundPenalty = 0;
  }

  room.deck = deck;
  room.currentTurn = starterSeat;
  room.turnPhase = 'discard';

  scheduleTurn(room);
  broadcastRoom(room);
}

function scheduleTurn(room) {
  clearTimers(room);
  if (room.status !== 'playing') return;

  const durationMs = room.settings.turnTime * 1000;
  room.turnDeadline = Date.now() + durationMs;

  room.turnTimer = setTimeout(() => {
    handleAutoTimeout(room);
  }, durationMs + 300);

  const activePlayer = room.seats[room.currentTurn];
  if (activePlayer && activePlayer.isBot) {
    room.botTimer = setTimeout(() => {
      runBotTurn(room, room.currentTurn);
    }, 1150);
  }
}

function handleAutoTimeout(room) {
  if (room.status !== 'playing') return;
  const seat = room.currentTurn;
  const player = room.seats[seat];
  if (!player) return;

  // Yandan almış ve açmamışsa geri ver ve desteden çek
  if (room.drewFromLeftTile) {
    const tile = room.drewFromLeftTile;
    room.drewFromLeftTile = null;
    const idx = player.hand.findIndex(t => t.id === tile.id);
    if (idx !== -1) player.hand.splice(idx, 1);
    const leftSeat = (seat + 3) % 4;
    room.discardPiles[leftSeat].push(tile);
    room.turnPhase = 'draw';
  }

  if (room.turnPhase === 'draw') {
    if (room.deck.length === 0) {
      finishRound(room, -1, 'deck_empty');
      return;
    }
    const drawn = room.deck.pop();
    player.hand.push(drawn);
    room.turnPhase = 'discard';
  }

  if (room.turnPhase === 'discard' && player.hand.length > 0) {
    // Okey olmayan ilk taşı otomatik at
    const nonOkeyIdx = player.hand.findIndex(t => !resolveTile(t, room.okeyTile).isOkey);
    const discardIdx = nonOkeyIdx !== -1 ? nonOkeyIdx : 0;
    const [discarded] = player.hand.splice(discardIdx, 1);
    completeDiscard(room, seat, discarded, true);
  }
}

function completeDiscard(room, seat, tile, skipPenaltyCheck = false) {
  const player = room.seats[seat];
  room.drewFromLeftTile = null;

  // Cezalı mod kontrolü: Okey atma veya işlek taş atma
  if (room.settings.isPenalized && !skipPenaltyCheck) {
    const resolved = resolveTile(tile, room.okeyTile);
    if (resolved.isOkey) {
      player.roundPenalty += 101;
      io.to(room.code).emit('toast', {
        type: 'warning',
        text: `🔥 CEZA! ${player.name} Okey taşını attı (+101 ceza).`
      });
    } else if (room.openedSeries.length > 0) {
      const isPlayable = room.openedSeries.some(m => canLayoffTileOnMeld(m, tile, room.okeyTile).valid);
      if (isPlayable) {
        player.roundPenalty += 101;
        io.to(room.code).emit('toast', {
          type: 'warning',
          text: `🔥 CEZA! ${player.name} işlek taş attı (+101 ceza).`
        });
      }
    }
  }

  room.discardPiles[seat].push(tile);

  // El bitti mi?
  if (player.hand.length === 0) {
    const isOkeyFinish = resolveTile(tile, room.okeyTile).isOkey;
    finishRound(room, seat, isOkeyFinish ? 'okey_finish' : 'normal_finish');
    return;
  }

  if (room.deck.length === 0) {
    finishRound(room, -1, 'deck_empty');
    return;
  }

  room.currentTurn = (seat + 1) % 4;
  room.turnPhase = 'draw';
  scheduleTurn(room);
  broadcastRoom(room);
}

function finishRound(room, winnerSeat, reason) {
  clearTimers(room);
  room.status = 'round_end';

  const winner = winnerSeat >= 0 ? room.seats[winnerSeat] : null;
  const multiplier = (winner && winner.openType === 'pairs') || reason === 'okey_finish' ? 2 : 1;

  const roundScores = room.seats.map((p, idx) => {
    if (idx === winnerSeat) {
      const bonus = -101 * multiplier;
      return bonus + p.roundPenalty;
    }
    if (!p.hasOpened) {
      return 202 * multiplier + p.roundPenalty;
    }
    const handSum = p.hand.reduce((acc, t) => {
      const r = resolveTile(t, room.okeyTile);
      return acc + (r.isOkey ? 101 : r.effectiveNumber);
    }, 0);
    return handSum * multiplier + p.roundPenalty;
  });

  room.seats.forEach((p, idx) => {
    p.totalScore += roundScores[idx];
  });

  const note =
    winnerSeat >= 0
      ? `${winner.name} eli bitirdi${multiplier === 2 ? ' (x2)' : ''}`
      : 'Deste bitti';

  room.yazboz.push({
    round: room.roundNumber,
    scores: roundScores,
    note
  });

  room.roundNumber += 1;
  room.dealerSeat = (room.dealerSeat + 1) % 4;

  broadcastRoom(room);
  io.to(room.code).emit('roundEnded', {
    winnerName: winner ? winner.name : null,
    reason,
    roundScores,
    yazboz: room.yazboz
  });
}

// Bot için eldeki en iyi seri/grup kombinasyonlarını bul
function findBotMelds(hand, okeyTile) {
  const remaining = [...hand];
  const melds = [];

  // Önce aynı sayı gruplarını (3'lü / 4'lü) bul
  for (let num = 13; num >= 1; num--) {
    const byColor = new Map();
    for (const t of remaining) {
      const r = resolveTile(t, okeyTile);
      if (!r.isOkey && r.effectiveNumber === num && !byColor.has(r.effectiveColor)) {
        byColor.set(r.effectiveColor, t);
      }
    }
    if (byColor.size >= 3) {
      const groupTiles = Array.from(byColor.values());
      const v = validateMeld(groupTiles, okeyTile);
      if (v.valid) {
        melds.push({ tiles: groupTiles, points: v.points });
        const usedIds = new Set(groupTiles.map(x => x.id));
        for (let i = remaining.length - 1; i >= 0; i--) {
          if (usedIds.has(remaining[i].id)) remaining.splice(i, 1);
        }
      }
    }
  }

  // Sonra aynı renk ardışık serileri bul
  for (const color of COLORS) {
    let foundRun = true;
    while (foundRun) {
      foundRun = false;
      const colorTiles = remaining
        .filter(t => {
          const r = resolveTile(t, okeyTile);
          return !r.isOkey && r.effectiveColor === color;
        })
        .sort((a, b) => resolveTile(a, okeyTile).effectiveNumber - resolveTile(b, okeyTile).effectiveNumber);

      // Tekil numaraları al
      const uniqueSeq = [];
      const seenNums = new Set();
      for (const t of colorTiles) {
        const n = resolveTile(t, okeyTile).effectiveNumber;
        if (!seenNums.has(n)) {
          seenNums.add(n);
          uniqueSeq.push(t);
        }
      }

      let bestRun = [];
      let currentRun = [];
      for (let i = 0; i < uniqueSeq.length; i++) {
        if (currentRun.length === 0) {
          currentRun.push(uniqueSeq[i]);
        } else {
          const prevN = resolveTile(currentRun[currentRun.length - 1], okeyTile).effectiveNumber;
          const currN = resolveTile(uniqueSeq[i], okeyTile).effectiveNumber;
          if (currN === prevN + 1) {
            currentRun.push(uniqueSeq[i]);
          } else {
            if (currentRun.length >= 3 && currentRun.length > bestRun.length) {
              bestRun = [...currentRun];
            }
            currentRun = [uniqueSeq[i]];
          }
        }
      }
      if (currentRun.length >= 3 && currentRun.length > bestRun.length) {
        bestRun = [...currentRun];
      }

      if (bestRun.length >= 3) {
        const v = validateMeld(bestRun, okeyTile);
        if (v.valid) {
          melds.push({ tiles: bestRun, points: v.points });
          const usedIds = new Set(bestRun.map(x => x.id));
          for (let i = remaining.length - 1; i >= 0; i--) {
            if (usedIds.has(remaining[i].id)) remaining.splice(i, 1);
          }
          foundRun = true;
        }
      }
    }
  }

  const totalPoints = melds.reduce((sum, m) => sum + m.points, 0);
  return { melds, totalPoints, remaining };
}

function runBotTurn(room, seat) {
  if (room.status !== 'playing' || room.currentTurn !== seat) return;
  const bot = room.seats[seat];
  if (!bot || !bot.isBot) return;

  // 1. Taş çekme aşaması
  if (room.turnPhase === 'draw') {
    if (room.deck.length === 0) {
      finishRound(room, -1, 'deck_empty');
      return;
    }
    const drawn = room.deck.pop();
    bot.hand.push(drawn);
    room.turnPhase = 'discard';
  }

  // 2. El açma veya işlek taş ekleme kontrolü (Dinamik baraja göre!)
  const partnerSeat = (seat + 2) % 4;
  const partnerOpened = room.settings.isPaired && room.seats[partnerSeat]?.hasOpened;
  const requiredThreshold = partnerOpened ? 0 : room.seriesThreshold;

  const { melds, totalPoints, remaining } = findBotMelds(bot.hand, room.okeyTile);
  if (!bot.hasOpened && melds.length > 0 && totalPoints >= requiredThreshold && remaining.length >= 1) {
    bot.hasOpened = true;
    bot.openType = 'series';
    const usedIds = new Set(melds.flatMap(m => m.tiles.map(t => t.id)));
    bot.hand = bot.hand.filter(t => !usedIds.has(t.id));

    for (const m of melds) {
      room.openedSeries.push({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerSeat: seat,
        ownerName: bot.name,
        tiles: m.tiles,
        points: m.points
      });
    }

    if (room.settings.isKatlamali && totalPoints >= room.seriesThreshold) {
      room.seriesThreshold = totalPoints + 1;
      room.lastOpener = { name: bot.name, points: totalPoints, type: 'series' };
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `📈 ${bot.name} ${totalPoints} ile el açtı! Yeni baraj: ${room.seriesThreshold}`
      });
    } else {
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `✨ ${bot.name} ${totalPoints} puanla el açtı!`
      });
    }
  } else if (bot.hasOpened && melds.length > 0 && remaining.length >= 1) {
    // Açmış bot elindeki yeni perleri de yere indirebilir
    const usedIds = new Set(melds.flatMap(m => m.tiles.map(t => t.id)));
    bot.hand = bot.hand.filter(t => !usedIds.has(t.id));
    for (const m of melds) {
      room.openedSeries.push({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerSeat: seat,
        ownerName: bot.name,
        tiles: m.tiles,
        points: m.points
      });
    }
  }

  // 3. Güvenli taş atma (Okey ve işlek taş atmamaya çalış)
  if (bot.hand.length > 0) {
    let candidateIdx = bot.hand.findIndex(t => {
      const r = resolveTile(t, room.okeyTile);
      if (r.isOkey) return false;
      const isPlayable = room.openedSeries.some(m => canLayoffTileOnMeld(m, t, room.okeyTile).valid);
      return !isPlayable;
    });
    if (candidateIdx === -1) {
      candidateIdx = bot.hand.findIndex(t => !resolveTile(t, room.okeyTile).isOkey);
    }
    if (candidateIdx === -1) candidateIdx = 0;

    const [discarded] = bot.hand.splice(candidateIdx, 1);
    completeDiscard(room, seat, discarded, false);
  }
}

function buildClientState(room, viewerSeat) {
  return {
    code: room.code,
    status: room.status,
    settings: room.settings,
    roundNumber: room.roundNumber,
    currentTurn: room.currentTurn,
    turnPhase: room.turnPhase,
    turnDeadline: room.turnDeadline,
    gosterge: room.gosterge,
    okeyTile: room.okeyTile,
    okeyColorName: room.okeyTile
      ? `${COLOR_NAMES_TR[room.okeyTile.color]} ${room.okeyTile.number}`
      : '',
    deckCount: room.deck.length,
    discardPiles: room.discardPiles,
    openedSeries: room.openedSeries,
    openedPairs: room.openedPairs,
    seriesThreshold: room.seriesThreshold,
    pairsThreshold: room.pairsThreshold,
    lastOpener: room.lastOpener,
    drewFromLeftTileId: room.drewFromLeftTile ? room.drewFromLeftTile.id : null,
    mySeat: viewerSeat,
    isHost: room.seats[viewerSeat]?.id === room.hostId,
    seats: room.seats.map((s, idx) => {
      if (!s) return null;
      return {
        seatIndex: idx,
        name: s.name,
        isBot: s.isBot,
        connected: s.connected,
        tileCount: s.hand.length,
        hasOpened: s.hasOpened,
        openType: s.openType,
        totalScore: s.totalScore,
        roundPenalty: s.roundPenalty,
        hand: idx === viewerSeat ? s.hand : undefined
      };
    }),
    yazboz: room.yazboz,
    chat: room.chat.slice(-40)
  };
}

function broadcastRoom(room) {
  for (let i = 0; i < 4; i++) {
    const seat = room.seats[i];
    if (seat && !seat.isBot && seat.id) {
      io.to(seat.id).emit('gameState', buildClientState(room, i));
    }
  }
}

io.on('connection', socket => {
  socket.on('createRoom', ({ playerName, options }, cb) => {
    const code = generateRoomCode();
    const room = createRoomState(code, playerName, socket.id, options);
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.seatIndex = 0;

    if (cb) cb({ ok: true, code });
    broadcastRoom(room);
  });

  socket.on('joinRoom', ({ code, playerName, preferredSeat }, cb) => {
    const room = getRoom(code);
    if (!room) {
      if (cb) cb({ ok: false, message: 'Oda bulunamadı!' });
      return;
    }

    // Aynı isimle kopan oyuncu varsa geri bağla
    const reconnectIdx = room.seats.findIndex(
      s => s && !s.isBot && !s.connected && s.name.toLowerCase() === (playerName || '').trim().toLowerCase()
    );
    if (reconnectIdx !== -1) {
      room.seats[reconnectIdx].id = socket.id;
      room.seats[reconnectIdx].connected = true;
      socket.join(room.code);
      socket.data.roomCode = room.code;
      socket.data.seatIndex = reconnectIdx;
      if (cb) cb({ ok: true, code: room.code });
      broadcastRoom(room);
      return;
    }

    if (room.status !== 'lobby') {
      if (cb) cb({ ok: false, message: 'Bu odada oyun çoktan başladı!' });
      return;
    }

    let seatIdx = -1;
    if (
      preferredSeat !== undefined &&
      preferredSeat !== null &&
      room.seats[preferredSeat] === null
    ) {
      seatIdx = Number(preferredSeat);
    } else {
      seatIdx = room.seats.findIndex(s => s === null);
    }

    if (seatIdx === -1) {
      if (cb) cb({ ok: false, message: 'Oda dolu!' });
      return;
    }

    room.seats[seatIdx] = {
      seatIndex: seatIdx,
      id: socket.id,
      name: (playerName || `Oyuncu ${seatIdx + 1}`).slice(0, 16),
      isBot: false,
      connected: true,
      hand: [],
      hasOpened: false,
      openType: null,
      totalScore: 0,
      roundPenalty: 0
    };

    socket.join(room.code);
    socket.data.roomCode = room.code;
    socket.data.seatIndex = seatIdx;

    if (cb) cb({ ok: true, code: room.code });
    broadcastRoom(room);
  });

  socket.on('selectSeat', ({ targetSeat }) => {
    const room = getRoom(socket.data.roomCode);
    const currentSeat = socket.data.seatIndex;
    if (!room || room.status !== 'lobby') return;
    const t = Number(targetSeat);
    if (t < 0 || t > 3 || room.seats[t] !== null) return;

    room.seats[t] = { ...room.seats[currentSeat], seatIndex: t };
    room.seats[currentSeat] = null;
    socket.data.seatIndex = t;
    broadcastRoom(room);
  });

  socket.on('updateSettings', newSettings => {
    const room = getRoom(socket.data.roomCode);
    if (!room || room.status !== 'lobby') return;
    if (room.hostId !== socket.id) return;

    if (newSettings.isPaired !== undefined) room.settings.isPaired = Boolean(newSettings.isPaired);
    if ([30, 45, 60, 75].includes(Number(newSettings.turnTime))) {
      room.settings.turnTime = Number(newSettings.turnTime);
    }
    if (newSettings.isPenalized !== undefined) room.settings.isPenalized = Boolean(newSettings.isPenalized);
    if (newSettings.isKatlamali !== undefined) room.settings.isKatlamali = Boolean(newSettings.isKatlamali);

    broadcastRoom(room);
  });

  socket.on('startGame', () => {
    const room = getRoom(socket.data.roomCode);
    if (!room) return;
    if (room.hostId !== socket.id) return;
    fillEmptySeatsWithBots(room);
    startRound(room);
  });

  socket.on('nextRound', () => {
    const room = getRoom(socket.data.roomCode);
    if (!room || room.status !== 'round_end') return;
    startRound(room);
  });

  socket.on('drawFromDeck', () => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing') return;
    if (room.currentTurn !== seat || room.turnPhase !== 'draw') return;
    if (room.deck.length === 0) {
      finishRound(room, -1, 'deck_empty');
      return;
    }
    const tile = room.deck.pop();
    room.seats[seat].hand.push(tile);
    room.turnPhase = 'discard';
    room.drewFromLeftTile = null;
    broadcastRoom(room);
  });

  socket.on('drawFromLeft', () => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing') return;
    if (room.currentTurn !== seat || room.turnPhase !== 'draw') return;

    const leftSeat = (seat + 3) % 4;
    const leftPile = room.discardPiles[leftSeat];
    if (!leftPile || leftPile.length === 0) return;

    const tile = leftPile.pop();
    room.seats[seat].hand.push(tile);
    room.turnPhase = 'discard';
    room.drewFromLeftTile = room.seats[seat].hasOpened ? null : tile;
    broadcastRoom(room);
  });

  socket.on('undoDrawFromLeft', () => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing') return;
    if (room.currentTurn !== seat || !room.drewFromLeftTile) return;

    const player = room.seats[seat];
    const idx = player.hand.findIndex(t => t.id === room.drewFromLeftTile.id);
    if (idx !== -1) {
      player.hand.splice(idx, 1);
    }
    const leftSeat = (seat + 3) % 4;
    room.discardPiles[leftSeat].push(room.drewFromLeftTile);
    room.drewFromLeftTile = null;
    room.turnPhase = 'draw';
    broadcastRoom(room);
  });

  socket.on('openSeries', ({ meldGroups }, cb) => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing' || room.currentTurn !== seat) return;
    if (room.turnPhase !== 'discard') {
      if (cb) cb({ ok: false, message: 'Önce taş çekmelisin!' });
      return;
    }

    const player = room.seats[seat];
    if (!Array.isArray(meldGroups) || meldGroups.length === 0) {
      if (cb) cb({ ok: false, message: 'Açılacak geçerli per bulunamadı!' });
      return;
    }

    let totalPoints = 0;
    const validatedMelds = [];
    const usedIds = new Set();

    for (const idList of meldGroups) {
      const tiles = idList
        .map(id => player.hand.find(t => t.id === id))
        .filter(Boolean);
      if (tiles.length !== idList.length) {
        if (cb) cb({ ok: false, message: 'Seçilen taşlardan biri elinde bulunamadı.' });
        return;
      }
      for (const t of tiles) {
        if (usedIds.has(t.id)) {
          if (cb) cb({ ok: false, message: 'Aynı taş birden fazla perde kullanılamaz.' });
          return;
        }
        usedIds.add(t.id);
      }
      const res = validateMeld(tiles, room.okeyTile);
      if (!res.valid) {
        if (cb) cb({ ok: false, message: 'Geçersiz per dizilimi var! Seri veya grup kurallarını kontrol et.' });
        return;
      }
      totalPoints += res.points;
      validatedMelds.push({ tiles, points: res.points });
    }

    // Atacak en az 1 taş kalmalı
    if (player.hand.length - usedIds.size < 1) {
      if (cb) cb({ ok: false, message: 'El açtıktan sonra yere atacak en az 1 taşın kalmalı!' });
      return;
    }

    // Yandan taş alındıysa o taş mutlaka açılan perlerin içinde kullanılmalı
    if (room.drewFromLeftTile && !usedIds.has(room.drewFromLeftTile.id)) {
      if (cb) cb({ ok: false, message: 'Yandan aldığın taşı açtığın perlerde kullanmalısın!' });
      return;
    }

    const partnerSeat = (seat + 2) % 4;
    const partnerOpened = room.settings.isPaired && room.seats[partnerSeat]?.hasOpened;
    const requiredThreshold = player.hasOpened || partnerOpened ? 0 : room.seriesThreshold;

    if (totalPoints < requiredThreshold) {
      if (cb) {
        cb({
          ok: false,
          message: `Baraj yetersiz! Açmak için en az ${requiredThreshold} puan gerekiyor (Senin: ${totalPoints}).`
        });
      }
      return;
    }

    const wasAlreadyOpened = player.hasOpened;
    player.hasOpened = true;
    if (!player.openType) player.openType = 'series';
    room.drewFromLeftTile = null;

    player.hand = player.hand.filter(t => !usedIds.has(t.id));
    for (const vm of validatedMelds) {
      room.openedSeries.push({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerSeat: seat,
        ownerName: player.name,
        tiles: vm.tiles,
        points: vm.points
      });
    }

    // KATLAMALI MOD BARAJ YÜKSELTME
    if (!wasAlreadyOpened && room.settings.isKatlamali && totalPoints >= room.seriesThreshold) {
      room.seriesThreshold = totalPoints + 1;
      room.lastOpener = { name: player.name, points: totalPoints, type: 'series' };
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `🔥 KATLAMALI! ${player.name} ${totalPoints} ile açtı. Yeni seri barajı: ${room.seriesThreshold}`
      });
    } else if (!wasAlreadyOpened) {
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `✨ ${player.name} ${totalPoints} puanla el açtı!`
      });
    }

    if (cb) cb({ ok: true, totalPoints, newThreshold: room.seriesThreshold });
    broadcastRoom(room);
  });

  socket.on('openPairs', ({ pairGroups }, cb) => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing' || room.currentTurn !== seat) return;
    if (room.turnPhase !== 'discard') {
      if (cb) cb({ ok: false, message: 'Önce taş çekmelisin!' });
      return;
    }

    const player = room.seats[seat];
    if (!Array.isArray(pairGroups) || pairGroups.length === 0) {
      if (cb) cb({ ok: false, message: 'Açılacak geçerli çift bulunamadı!' });
      return;
    }

    const validatedPairs = [];
    const usedIds = new Set();

    for (const idList of pairGroups) {
      const tiles = idList
        .map(id => player.hand.find(t => t.id === id))
        .filter(Boolean);
      if (tiles.length !== 2 || !validatePair(tiles, room.okeyTile)) {
        if (cb) cb({ ok: false, message: 'Seçilen taşlar geçerli bir çift oluşturmuyor!' });
        return;
      }
      for (const t of tiles) {
        if (usedIds.has(t.id)) {
          if (cb) cb({ ok: false, message: 'Aynı taş birden fazla çiftte kullanılamaz.' });
          return;
        }
        usedIds.add(t.id);
      }
      validatedPairs.push(tiles);
    }

    if (player.hand.length - usedIds.size < 1) {
      if (cb) cb({ ok: false, message: 'Çift açtıktan sonra yere atacak en az 1 taşın kalmalı!' });
      return;
    }

    if (room.drewFromLeftTile && !usedIds.has(room.drewFromLeftTile.id)) {
      if (cb) cb({ ok: false, message: 'Yandan aldığın taşı açtığın çiftlerde kullanmalısın!' });
      return;
    }

    const partnerSeat = (seat + 2) % 4;
    const partnerOpened = room.settings.isPaired && room.seats[partnerSeat]?.hasOpened;
    const requiredPairs = player.hasOpened || partnerOpened ? 1 : room.pairsThreshold;

    if (validatedPairs.length < requiredPairs) {
      if (cb) {
        cb({
          ok: false,
          message: `Çift barajı yetersiz! En az ${requiredPairs} çift gerekiyor (Senin: ${validatedPairs.length}).`
        });
      }
      return;
    }

    const wasAlreadyOpened = player.hasOpened;
    player.hasOpened = true;
    player.openType = 'pairs';
    room.drewFromLeftTile = null;

    player.hand = player.hand.filter(t => !usedIds.has(t.id));
    for (const pt of validatedPairs) {
      room.openedPairs.push({
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerSeat: seat,
        ownerName: player.name,
        tiles: pt
      });
    }

    // KATLAMALI MOD ÇİFT BARAJI YÜKSELTME
    if (!wasAlreadyOpened && room.settings.isKatlamali && validatedPairs.length >= room.pairsThreshold) {
      room.pairsThreshold = validatedPairs.length + 1;
      room.lastOpener = { name: player.name, points: validatedPairs.length, type: 'pairs' };
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `🔥 KATLAMALI ÇİFT! ${player.name} ${validatedPairs.length} çift açtı. Yeni çift barajı: ${room.pairsThreshold}`
      });
    } else if (!wasAlreadyOpened) {
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `✨ ${player.name} ${validatedPairs.length} çift ile el açtı!`
      });
    }

    if (cb) cb({ ok: true, pairCount: validatedPairs.length, newPairsThreshold: room.pairsThreshold });
    broadcastRoom(room);
  });

  // Açılmış pere işlek taş ekleme
  socket.on('layoffTile', ({ meldId, tileId }, cb) => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing' || room.currentTurn !== seat) return;
    if (room.turnPhase !== 'discard') {
      if (cb) cb({ ok: false, message: 'Önce taş çekmelisin!' });
      return;
    }

    const player = room.seats[seat];
    if (!player.hasOpened) {
      if (cb) cb({ ok: false, message: 'İşlek taş atmak için önce elini açmalısın!' });
      return;
    }
    if (player.hand.length <= 1) {
      if (cb) cb({ ok: false, message: 'Son taşını yere atarak bitirmelisin!' });
      return;
    }

    const tileIdx = player.hand.findIndex(t => t.id === tileId);
    const meld = room.openedSeries.find(m => m.id === meldId);
    if (tileIdx === -1 || !meld) return;

    const tile = player.hand[tileIdx];
    const check = canLayoffTileOnMeld(meld, tile, room.okeyTile);
    if (!check.valid) {
      if (cb) cb({ ok: false, message: 'Bu taş seçilen pere uymuyor!' });
      return;
    }

    player.hand.splice(tileIdx, 1);
    meld.tiles = check.newTiles;
    if (check.swappedOkey) {
      player.hand.push(check.swappedOkey);
      io.to(room.code).emit('toast', {
        type: 'info',
        text: `🃏 ${player.name} yerdeki Okey taşını aldı!`
      });
    }

    if (cb) cb({ ok: true });
    broadcastRoom(room);
  });

  socket.on('discardTile', ({ tileId }, cb) => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || room.status !== 'playing') return;
    if (room.currentTurn !== seat || room.turnPhase !== 'discard') {
      if (cb) cb({ ok: false, message: 'Şu an taş atamazsın!' });
      return;
    }

    if (room.drewFromLeftTile) {
      if (cb) {
        cb({
          ok: false,
          message: 'Yandan taş aldın! Önce elini açmalı ya da Geri Al demelisin.'
        });
      }
      return;
    }

    const player = room.seats[seat];
    const idx = player.hand.findIndex(t => t.id === tileId);
    if (idx === -1) return;

    const [discarded] = player.hand.splice(idx, 1);
    if (cb) cb({ ok: true });
    completeDiscard(room, seat, discarded, false);
  });

  socket.on('sendChat', ({ text }) => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || seat === undefined) return;
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    const sender = room.seats[seat]?.name || 'Oyuncu';
    room.chat.push({
      id: Date.now(),
      sender,
      text: clean,
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    });
    broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const room = getRoom(socket.data.roomCode);
    const seat = socket.data.seatIndex;
    if (!room || seat === undefined) return;
    const p = room.seats[seat];
    if (!p) return;

    if (room.status === 'lobby') {
      room.seats[seat] = null;
      if (room.hostId === socket.id) {
        const nextHuman = room.seats.find(s => s && !s.isBot);
        if (nextHuman) {
          room.hostId = nextHuman.id;
        } else {
          clearTimers(room);
          rooms.delete(room.code);
          return;
        }
      }
    } else {
      p.connected = false;
    }
    broadcastRoom(room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`101 Okey Yanyana v4.7 sunucusu http://localhost:${PORT} adresinde çalışıyor!`);
});
