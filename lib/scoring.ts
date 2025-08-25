export type ParsedRound = {
  roundName: string;
  rows: { name: string; votes: number; voters: string[] }[]; // name = 候选人（用户名），voters = 投票者列表
};

export type RankedRound = {
  roundName: string;
  rows: { name: string; votes: number; voters: string[]; rank: number | null }[];
};

export type ScoreRow = {
  name: string; // 投票者
  total: number;
  stats: {
    participatedRounds: number;
    isFullAttendance: boolean;
    firstHits: number;
    secondHits: number;
    thirdHits: number;
  };
};

export type ScoreWeights = {
  baseParticipation: number; // 每轮参与基础分
  fullAttendanceBonus: boolean; // 满勤 +20
  firstWeight: number; // 命中第一
  secondWeight: number; // 命中第二
  thirdWeight: number; // 命中第三
};

export function mergeRounds(rounds: ParsedRound[]): RankedRound[] {
  return rounds.map(r => rankRound(r));
}

function rankRound(round: ParsedRound): RankedRound {
  const sorted = [...round.rows].sort((a, b) => b.votes - a.votes);
  let currentRank = 0;
  let lastVotes: number | null = null;
  const rows = sorted.map(row => {
    if (lastVotes === null || row.votes !== lastVotes) {
      currentRank += 1;
      lastVotes = row.votes;
    }
    // rank: 1,2,3,...，票数相同则同名次
    return { ...row, rank: currentRank };
  });
  return { roundName: round.roundName, rows };
}

export function computeScores(rounds: RankedRound[], weights: ScoreWeights): { results: ScoreRow[]; perRound: RankedRound[] } {
  // 构建所有投票者集合
  const voterSet = new Set<string>();
  for (const r of rounds) {
    for (const row of r.rows) {
      for (const voter of row.voters) {
        const v = voter.trim();
        if (v) voterSet.add(v);
      }
    }
  }

  const totalRounds = rounds.length;

  const base: Record<string, number> = {};
  const stats: Record<string, ScoreRow["stats"]> = {};
  for (const voter of voterSet) {
    base[voter] = 0;
    stats[voter] = {
      participatedRounds: 0,
      isFullAttendance: false,
      firstHits: 0,
      secondHits: 0,
      thirdHits: 0
    };
  }

  // 逐轮计算参与与命中
  for (const r of rounds) {
    const participatedThisRound = new Set<string>();

    // 命中集合
    const firstSet = new Set<string>();
    const secondSet = new Set<string>();
    const thirdSet = new Set<string>();

    for (const row of r.rows) {
      // 标记参与者
      for (const voter of row.voters) {
        const v = voter.trim();
        if (!v) continue;
        participatedThisRound.add(v);
      }
      // 收集命中名单
      if (row.rank === 1) {
        row.voters.forEach(v => {
          const t = v.trim();
          if (t) firstSet.add(t);
        });
      } else if (row.rank === 2) {
        row.voters.forEach(v => {
          const t = v.trim();
          if (t) secondSet.add(t);
        });
      } else if (row.rank === 3) {
        row.voters.forEach(v => {
          const t = v.trim();
          if (t) thirdSet.add(t);
        });
      }
    }

    // 发放参与基础分（每轮一次）
    for (const voter of participatedThisRound) {
      base[voter] = (base[voter] ?? 0) + weights.baseParticipation;
      stats[voter].participatedRounds += 1;
    }

    // 发放命中分（每轮至多各一次，不累加同名次多选）
    for (const v of firstSet) stats[v].firstHits += 1;
    for (const v of secondSet) stats[v].secondHits += 1;
    for (const v of thirdSet) stats[v].thirdHits += 1;
  }

  const results: ScoreRow[] = [];
  for (const voter of voterSet) {
    let total = base[voter];
    total += stats[voter].firstHits * weights.firstWeight;
    total += stats[voter].secondHits * weights.secondWeight;
    total += stats[voter].thirdHits * weights.thirdWeight;
    if (weights.fullAttendanceBonus && stats[voter].participatedRounds === totalRounds && totalRounds > 0) {
      total += 20; // 全勤 +20
      stats[voter].isFullAttendance = true;
    } else {
      stats[voter].isFullAttendance = false;
    }
    results.push({ name: voter, total, stats: { ...stats[voter] } });
  }

  results.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  return { results, perRound: rounds };
}


