import {useEffect, useMemo, useState} from 'preact/hooks';

// columns: [{key, label, render(row), sort(row) -> comparable, align}]
export function DataTable({rows, columns, onRow, initialSort, pageSize = 25, selectable, selected, onSelect, empty, rowKey = r => r.id}) {
 const [sort, setSort] = useState(initialSort || null); // {key, dir}
 const [page, setPage] = useState(0);
 useEffect(() => setPage(0), [rows.length]);
 const sorted = useMemo(() => {
  if (!sort) return rows;
  const column = columns.find(c => c.key === sort.key);
  if (!column?.sort) return rows;
  const dir = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
   const x = column.sort(a), y = column.sort(b);
   return (x > y ? 1 : x < y ? -1 : 0) * dir;
  });
 }, [rows, sort]);
 const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
 const view = sorted.slice(page * pageSize, page * pageSize + pageSize);
 const allOnPage = view.length > 0 && view.every(r => selected?.has(rowKey(r)));
 const toggleAll = () => {
  const next = new Set(selected);
  view.forEach(r => (allOnPage ? next.delete(rowKey(r)) : next.add(rowKey(r))));
  onSelect(next);
 };
 const toggle = (event, row) => {
  event.stopPropagation();
  const next = new Set(selected);
  next.has(rowKey(row)) ? next.delete(rowKey(row)) : next.add(rowKey(row));
  onSelect(next);
 };
 const header = column => {
  if (!column.sort) return column.label;
  const active = sort?.key === column.key;
  return <button class="sort" type="button" onClick={() => setSort({key: column.key, dir: active && sort.dir === 'desc' ? 'asc' : 'desc'})}>{column.label}<span class="arrow">{active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span></button>;
 };
 if (!rows.length) return empty || null;
 return (
  <>
   <div class="table-wrap">
    <table class="data">
     <thead><tr>
      {selectable && <th style={{width: 40}}><input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select all on this page" /></th>}
      {columns.map(c => <th key={c.key} style={{textAlign: c.align}} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>{header(c)}</th>)}
     </tr></thead>
     <tbody>{view.map(row => (
      <tr key={rowKey(row)} class={onRow ? 'clickable' : ''} onClick={onRow ? () => onRow(row) : undefined} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? e => e.key === 'Enter' && onRow(row) : undefined}>
       {selectable && <td onClick={e => toggle(e, row)}><input type="checkbox" checked={selected?.has(rowKey(row))} onClick={e => toggle(e, row)} aria-label="Select row" /></td>}
       {columns.map(c => <td key={c.key} style={{textAlign: c.align}}>{c.render ? c.render(row) : row[c.key]}</td>)}
      </tr>
     ))}</tbody>
    </table>
   </div>
   <div class="pager">
    <span>{sorted.length.toLocaleString()} {sorted.length === 1 ? 'row' : 'rows'}{pages > 1 ? ` · page ${page + 1} of ${pages}` : ''}</span>
    {pages > 1 && <span style={{display: 'flex', gap: 8}}><button class="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><button class="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button></span>}
   </div>
  </>
 );
}
