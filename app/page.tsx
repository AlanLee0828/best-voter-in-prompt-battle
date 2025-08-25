"use client";

import { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { computeScores, mergeRounds, type ParsedRound, type ScoreRow } from "@/lib/scoring";

type UploadState = {
  rounds: ParsedRound[];
  errors: string[];
};

export default function Page() {
  const [uploadState, setUploadState] = useState<UploadState>({ rounds: [], errors: [] });
  const [fullAttendanceBonus, setFullAttendanceBonus] = useState<boolean>(true);
  const [baseParticipation, setBaseParticipation] = useState<number>(20);
  const [firstWeight, setFirstWeight] = useState<number>(7);
  const [secondWeight, setSecondWeight] = useState<number>(4);
  const [thirdWeight, setThirdWeight] = useState<number>(1);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { results, perRound } = useMemo(() => {
    const merged = mergeRounds(uploadState.rounds);
    return computeScores(merged, {
      baseParticipation,
      fullAttendanceBonus,
      firstWeight,
      secondWeight,
      thirdWeight
    });
  }, [uploadState.rounds, baseParticipation, fullAttendanceBonus, firstWeight, secondWeight, thirdWeight]);

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const tasks: Promise<ParsedRound | null>[] = [];
    for (const file of Array.from(files)) {
      tasks.push(
        new Promise((resolve) => {
          Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (res) => {
              try {
                const data = res.data as Record<string, string>[];
                // 自动识别列：默认寻找 name, player, 投手 字样作为选手列；寻找 vote, 票数, count 字样作为票数列
                const cols = Object.keys(data[0] || {});
                const nameCol = cols.find(c => /^(用户名|name|player|选手|投手)$/i.test(c.trim())) || cols[0];
                const voteCol = cols.find(c => /^(票数|vote|votes|count)$/i.test(c.trim())) || cols[1] || cols[0];
                const votersCol = cols.find(c => /^(投票者|voters)$/i.test(c.trim()));
                const roundName = file.name;
                const round: ParsedRound = {
                  roundName,
                  rows: data
                    .map(r => {
                      const rawVoters = String(r[votersCol ?? "投票者"] ?? "");
                      const voters = rawVoters
                        .split(/[;；,，\s]+/)
                        .map(s => s.trim())
                        .filter(Boolean);
                      return {
                        name: String(r[nameCol] ?? "").trim(),
                        votes: Number(r[voteCol] ?? (voters.length || 0)),
                        voters
                      };
                    })
                    .filter(r => r.name.length > 0 && Number.isFinite(r.votes))
                };
                resolve(round);
              } catch (e) {
                resolve(null);
              }
            },
            error: () => resolve(null)
          });
        })
      );
    }

    Promise.all(tasks).then(parsed => {
      const rounds = parsed.filter((r): r is ParsedRound => !!r);
      const errors: string[] = [];
      if (rounds.length === 0) errors.push("未能成功解析任何 CSV，请检查格式。");
      setUploadState({ rounds, errors });
    });
  };

  const exportCsv = () => {
    const header = ["投票者", "总分", "参与轮数", "满勤", "第一名命中", "第二名命中", "第三名命中"];
    const rows = results.map(r => [
      r.name,
      r.total,
      r.stats.participatedRounds,
      r.stats.isFullAttendance ? "是" : "否",
      r.stats.firstHits,
      r.stats.secondHits,
      r.stats.thirdHits
    ]);
    const csv = Papa.unparse([header, ...rows]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "best-pitcher-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main>
      <h1>最佳投手评分计算器</h1>
      <p>导入多份 CSV（每份代表一轮）。规则：参与每轮 +{baseParticipation}，全勤 +20，命中第一/二/三名 +{firstWeight}/{secondWeight}/{thirdWeight}（并列不限人数）。</p>

      <section style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <input ref={inputRef} type="file" accept=".csv" multiple onChange={(e) => handleFiles(e.target.files)} />
        <button onClick={() => inputRef.current?.click()}>选择 CSV 文件</button>
        <label>
          基础参与分：
          <input type="number" value={baseParticipation} onChange={e => setBaseParticipation(Number(e.target.value) || 0)} style={{ width: 80, marginLeft: 8 }} />
        </label>
        <label>
          全勤加分：
          <input type="checkbox" checked={fullAttendanceBonus} onChange={e => setFullAttendanceBonus(e.target.checked)} style={{ marginLeft: 8 }} />
        </label>
        <label>
          第一/二/三权重：
          <input type="number" value={firstWeight} onChange={e => setFirstWeight(Number(e.target.value) || 0)} style={{ width: 60, marginLeft: 8 }} />
          <input type="number" value={secondWeight} onChange={e => setSecondWeight(Number(e.target.value) || 0)} style={{ width: 60, marginLeft: 8 }} />
          <input type="number" value={thirdWeight} onChange={e => setThirdWeight(Number(e.target.value) || 0)} style={{ width: 60, marginLeft: 8 }} />
        </label>
        <button onClick={exportCsv} disabled={results.length === 0}>导出结果 CSV</button>
      </section>

      {uploadState.errors.length > 0 && (
        <div style={{ color: "#b00" }}>
          {uploadState.errors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}

      <section style={{ marginTop: 16 }}>
        <h2>汇总结果（按总分降序）</h2>
        <ResultsTable rows={results} />
      </section>

      <section style={{ marginTop: 24 }}>
        <h2>每轮明细</h2>
        {perRound.map(r => (
          <div key={r.roundName} style={{ marginBottom: 16 }}>
            <h3>{r.roundName}</h3>
            <RoundTable rows={r.rows} />
          </div>
        ))}
      </section>
    </main>
  );
}

function ResultsTable({ rows }: { rows: ScoreRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <Th>排名</Th>
            <Th>投票者</Th>
            <Th>总分</Th>
            <Th>参与轮数</Th>
            <Th>满勤</Th>
            <Th>第一命中</Th>
            <Th>第二命中</Th>
            <Th>第三命中</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={r.name}>
              <Td>{idx + 1}</Td>
              <Td>{r.name}</Td>
              <Td>{r.total}</Td>
              <Td>{r.stats.participatedRounds}</Td>
              <Td>{r.stats.isFullAttendance ? "是" : "否"}</Td>
              <Td>{r.stats.firstHits}</Td>
              <Td>{r.stats.secondHits}</Td>
              <Td>{r.stats.thirdHits}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoundTable({ rows }: { rows: { name: string; votes: number; rank: number | null }[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <Th>选手</Th>
            <Th>票数</Th>
            <Th>名次</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={idx}>
              <Td>{r.name}</Td>
              <Td>{r.votes}</Td>
              <Td>{r.rank ?? "-"}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th style={{ textAlign: "left", borderBottom: "1px solid #ddd", padding: "8px 6px" }}>{children}</th>;
}

function Td({ children }: { children: React.ReactNode }) {
  return <td style={{ borderBottom: "1px solid #f0f0f0", padding: "8px 6px" }}>{children}</td>;
}


