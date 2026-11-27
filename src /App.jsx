import { useEffect, useMemo, useState } from "react";
import { AmmoraDataApiClient } from "@ammora-protocol/sdk";

const CHAIN_ID = 91_342n; // GIWA Sepolia testnet
const DATA_API = "https://ammora-giwa-sepolia-data.fly.dev";
const client = new AmmoraDataApiClient(DATA_API);

// BigInt-safe JSON for the raw view
const toJson = (value) =>
  JSON.stringify(
    value,
    (_, v) => (typeof v === "bigint" ? v.toString() : v),
    2
  );

// The API shape can change between 0.x releases, so read fields defensively.
function normalize(launch) {
  const token = launch?.token;
  const tokenObj = token && typeof token === "object" ? token : null;
  return {
    name: launch?.name ?? launch?.tokenName ?? tokenObj?.name ?? "Unnamed token",
    symbol: launch?.symbol ?? launch?.tokenSymbol ?? tokenObj?.symbol ?? "",
    address:
      launch?.tokenAddress ??
      tokenObj?.address ??
      (typeof token === "string" ? token : undefined) ??
      launch?.baseToken ??
      launch?.address ??
      "",
    creator: launch?.creator ?? launch?.owner ?? "",
    raw: launch,
  };
}

function extractList(result) {
  if (Array.isArray(result)) return result;
  return result?.items ?? result?.launches ?? result?.data ?? [];
}

const short = (a) => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

function LaunchCard({ item }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [copied, setCopied] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !detail && item.address) {
      try {
        setDetail(await client.getLaunch(CHAIN_ID, item.address));
      } catch (e) {
        setDetailError(e?.message ?? "Could not load launch details.");
      }
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard blocked: ignore */
    }
  }

  return (
    <li className="card">
      <div className="card-head">
        <div>
          <h3>{item.name}</h3>
          {item.symbol && <span className="sym">${item.symbol}</span>}
        </div>
        {item.address && (
          <button className="ghost" onClick={copy} aria-label="Copy token address">
            {copied ? "Copied" : short(item.address)}
          </button>
        )}
      </div>
      {item.creator && <p className="meta">Created by {short(item.creator)}</p>}
      <button className="link" onClick={toggle} aria-expanded={open}>
        {open ? "Hide details" : "Show details"}
      </button>
      {open && (
        <pre className="raw">
          {detailError || toJson(detail ?? item.raw)}
        </pre>
      )}
    </li>
  );
}

export default function App() {
  const [launches, setLaunches] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  async function load() {
    setStatus("loading");
    setError("");
    try {
      const result = await client.getLaunches({ chainId: CHAIN_ID });
      setLaunches(extractList(result).map(normalize));
      setStatus("ready");
    } catch (e) {
      setError(e?.message ?? "Request failed.");
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return launches;
    return launches.filter((l) =>
      [l.name, l.symbol, l.address].some((f) => f?.toLowerCase().includes(q))
    );
  }, [launches, query]);

  return (
    <main>
      <header className="hero">
        <p className="net">GIWA Sepolia testnet, chain {CHAIN_ID.toString()}</p>
        <h1>Every token launched on Ammora, in one list.</h1>
        <p className="sub">
          Live data from the Ammora Data API through the official SDK. Test
          tokens only, nothing here has real value.
        </p>
        <input
          type="search"
          placeholder="Search by name, symbol or address"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search launches"
        />
      </header>

      {status === "loading" && <p className="state">Loading launches…</p>}

      {status === "error" && (
        <div className="state err">
          <p>Could not load launches: {error}</p>
          <p className="hint">
            If this says “Failed to fetch”, the API may be blocking browser
            requests or be offline. Try again in a minute.
          </p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {status === "ready" && shown.length === 0 && (
        <p className="state">
          {launches.length === 0
            ? "No launches found yet."
            : "No launch matches your search."}
        </p>
      )}

      {status === "ready" && shown.length > 0 && (
        <>
          <p className="count">
            {shown.length} launch{shown.length === 1 ? "" : "es"}
          </p>
          <ul className="grid">
            {shown.map((item, i) => (
              <LaunchCard key={item.address || i} item={item} />
            ))}
          </ul>
        </>
      )}

      <footer>
        Built with @ammora-protocol/sdk 0.2.13. Unofficial community tool.
      </footer>
    </main>
  );
}
