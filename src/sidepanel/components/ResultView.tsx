import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { docToMarkdown } from '../../lib/markdown';
import type { ArchitectureDoc } from '../../lib/types';
import { Mermaid } from './Mermaid';

type Tab = 'overview' | 'architecture' | 'features' | 'diagrams' | 'markdown';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'features', label: 'Features' },
  { id: 'diagrams', label: 'Diagrams' },
  { id: 'markdown', label: 'Markdown' },
];

function List({ items }: { items: string[] }) {
  if (!items?.length) return <p className="muted">None specified.</p>;
  return (
    <ul>
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

export function ResultView({ doc }: { doc: ArchitectureDoc }) {
  const [tab, setTab] = useState<Tab>('overview');
  const markdown = useMemo(() => docToMarkdown(doc), [doc]);
  const [copied, setCopied] = useState(false);

  return (
    <div className="result">
      <div className="subtabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'subtab active' : 'subtab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <section>
          <h2>{doc.overview.title}</h2>
          <p>
            <strong>Purpose:</strong> {doc.overview.purpose}
          </p>
          <p>
            <strong>Domain:</strong> {doc.overview.domain}
          </p>
          <h3>Actors</h3>
          <List items={doc.overview.actors} />
          <h3>System Context</h3>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.overview.systemContext}</ReactMarkdown>
        </section>
      )}

      {tab === 'architecture' && (
        <section>
          <h3>Components</h3>
          {doc.architecture.components.map((c, i) => (
            <details key={i} className="card">
              <summary>{c.name}</summary>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{c.responsibility}</ReactMarkdown>
              <h4>Endpoints</h4>
              <List items={c.endpoints} />
              <h4>Dependencies</h4>
              <List items={c.dependencies} />
            </details>
          ))}

          <h3>Data Entities</h3>
          {doc.architecture.dataEntities.map((e, i) => (
            <details key={i} className="card">
              <summary>{e.name}</summary>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{e.description}</ReactMarkdown>
              <h4>Key Fields</h4>
              <List items={e.keyFields} />
              <h4>Relationships</h4>
              <List items={e.relationships} />
            </details>
          ))}

          {doc.architecture.integrations.length > 0 && (
            <>
              <h3>External Integrations</h3>
              <ul>
                {doc.architecture.integrations.map((it, i) => (
                  <li key={i}>
                    <strong>{it.name}:</strong> {it.description}
                  </li>
                ))}
              </ul>
            </>
          )}

          {doc.architecture.security.length > 0 && (
            <>
              <h3>Security</h3>
              <ul>
                {doc.architecture.security.map((s, i) => (
                  <li key={i}>
                    <strong>{s.scheme}:</strong> {s.description}
                  </li>
                ))}
              </ul>
            </>
          )}

          {doc.architecture.crossCuttingConcerns.length > 0 && (
            <>
              <h3>Cross-cutting Concerns</h3>
              <List items={doc.architecture.crossCuttingConcerns} />
            </>
          )}
        </section>
      )}

      {tab === 'features' && (
        <section>
          <h3>{doc.features.length} Features</h3>
          {doc.features.map((f, i) => (
            <details key={i} className="card">
              <summary>{f.name}</summary>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{f.description}</ReactMarkdown>
              <h4>Related Endpoints</h4>
              <List items={f.relatedEndpoints} />
              <h4>User Stories</h4>
              <List items={f.userStories} />
              <h4>Business Rules</h4>
              <List items={f.businessRules} />
              <h4>Acceptance Criteria</h4>
              <List items={f.acceptanceCriteria} />
              <h4>Dependencies</h4>
              <List items={f.dependencies} />
              <h4>Edge Cases</h4>
              <List items={f.edgeCases} />
            </details>
          ))}
        </section>
      )}

      {tab === 'diagrams' && (
        <section>
          {doc.architecture.diagrams.length === 0 && <p className="muted">No diagrams generated.</p>}
          {doc.architecture.diagrams.map((d, i) => (
            <div key={i} className="diagram">
              <h3>{d.title}</h3>
              <Mermaid code={d.mermaid} />
            </div>
          ))}
        </section>
      )}

      {tab === 'markdown' && (
        <section>
          <button
            className="btn small"
            onClick={() => {
              navigator.clipboard.writeText(markdown).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? 'Copied!' : 'Copy Markdown'}
          </button>
          <pre className="markdown-source">{markdown}</pre>
        </section>
      )}
    </div>
  );
}
