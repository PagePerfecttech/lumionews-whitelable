"use client";

import { useState } from "react";

export interface PollDTO {
  id: string;
  question: string;
  allowMultiple: boolean;
  expiresAt: string | null;
  totalVotes: number;
  voted: boolean;
  options: Array<{
    id: string;
    text: string;
    votes: number;
    percentage: number;
    youVoted: boolean;
  }>;
}

export function PollsClient({ initialPolls }: { initialPolls: PollDTO[] }) {
  const [polls, setPolls] = useState<PollDTO[]>(initialPolls);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleOption = (poll: PollDTO, optionId: string) => {
    setSelected((prev) => {
      const cur = prev[poll.id] || [];
      if (poll.allowMultiple) {
        return {
          ...prev,
          [poll.id]: cur.includes(optionId) ? cur.filter((id) => id !== optionId) : [...cur, optionId],
        };
      }
      return { ...prev, [poll.id]: [optionId] };
    });
  };

  const submitVote = async (pollId: string) => {
    const optionIds = selected[pollId] || [];
    if (optionIds.length === 0) return;
    setSubmittingId(pollId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pollId, optionIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to submit vote");
        return;
      }
      if (data && data.id) {
        setPolls((prev) => prev.map((p) => (p.id === pollId ? data : p)));
      }
    } catch {
      setErrorMsg("Network error submitting vote");
    } finally {
      setSubmittingId(null);
    }
  };

  if (polls.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
        <p className="text-base font-semibold text-gray-700">ప్రస్తుతం యాక్టివ్ పోల్స్ లేవు.</p>
        <p className="text-sm text-gray-500 mt-1">New reader polls will appear here once published by the newsroom.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">
          {errorMsg}
        </div>
      )}
      {polls.map((poll) => {
        const chosen = selected[poll.id] || [];
        return (
          <div key={poll.id} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4">{poll.question}</h2>
            <div className="space-y-2.5">
              {poll.options.map((opt) => {
                const isSelected = chosen.includes(opt.id);
                if (poll.voted) {
                  return (
                    <div key={opt.id} className="relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <div
                        className="absolute inset-y-0 left-0 bg-red-100 transition-all"
                        style={{ width: `${opt.percentage}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-3 text-sm">
                        <span className={`font-medium ${opt.youVoted ? "text-red-700 font-bold" : "text-gray-800"}`}>
                          {opt.text} {opt.youVoted ? "✓" : ""}
                        </span>
                        <span className="font-bold text-gray-700 tabular-nums">
                          {opt.percentage}% ({opt.votes})
                        </span>
                      </div>
                    </div>
                  );
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleOption(poll, opt.id)}
                    className={`w-full text-left rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
                      isSelected
                        ? "border-red-600 bg-red-50 text-red-900"
                        : "border-gray-200 bg-white hover:bg-gray-50 text-gray-800"
                    }`}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
              <span>మొత్తం ఓట్లు: {poll.totalVotes}</span>
              {!poll.voted && (
                <button
                  type="button"
                  disabled={chosen.length === 0 || submittingId === poll.id}
                  onClick={() => submitVote(poll.id)}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white font-bold text-xs disabled:opacity-50 hover:bg-red-700"
                >
                  {submittingId === poll.id ? "నమోదవుతోంది..." : "ఓటు వేయండి · Vote"}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
