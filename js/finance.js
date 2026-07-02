/* ============================================================
   js/finance.js — Área Económica
   Presupuesto mensual, ingresos/gastos, metas de ahorro y
   patrimonio neto con gráfico de evolución.
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, fmtDate, fmtMoney, modal, confirmAsk } from './ui.js';
import { addXP } from './evolution.js';
import { renderNetworthChart } from './charts.js';

const XP_TRANSACTION = 2;
const XP_SAVINGS_ADD = 5;
const XP_SAVINGS_DONE = 60;
const XP_NETWORTH = 5;

let month = todayKey().slice(0, 7); // 'yyyy-mm' visible

const monthTx = () => state.finance.transactions.filter((t) => t.date.startsWith(month));

export function renderFinanceSection(el) {
  const tx = monthTx().sort((a, b) => b.date.localeCompare(a.date));
  const income = tx.filter((t) => t.type === 'in').reduce((a, t) => a + t.amount, 0);
  const expense = tx.filter((t) => t.type === 'out').reduce((a, t) => a + t.amount, 0);
  const nw = [...state.finance.networth].sort((a, b) => a.date.localeCompare(b.date));
  const lastNw = nw[nw.length - 1];

  el.innerHTML = `
    <div class="card">
      <div class="card-title">
        <h2>💰 Resumen del mes</h2>
        <input type="month" id="fin-month" value="${month}" style="width:auto">
      </div>
      <div class="stat-row">
        <div class="stat-box"><div class="stat-num amount-in">${fmtMoney(income)}</div><div class="stat-label">Ingresos</div></div>
        <div class="stat-box"><div class="stat-num amount-out">${fmtMoney(expense)}</div><div class="stat-label">Gastos</div></div>
        <div class="stat-box"><div class="stat-num" style="color:${income - expense >= 0 ? 'var(--ok)' : 'var(--bad)'}">${fmtMoney(income - expense)}</div><div class="stat-label">Balance</div></div>
        ${lastNw ? `<div class="stat-box"><div class="stat-num">${fmtMoney(lastNw.assets - lastNw.debts)}</div><div class="stat-label">Patrimonio neto</div></div>` : ''}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><h2>📊 Presupuesto por categoría</h2><button class="btn small ghost" id="fin-cats">Editar</button></div>
        <div id="fin-budget">${budgetHTML()}</div>
      </div>
      <div class="card">
        <div class="card-title"><h2>🐷 Metas de ahorro</h2><button class="btn small" id="sav-new">+ Meta</button></div>
        <div id="fin-savings">${savingsHTML()}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>🧾 Movimientos de ${month}</h2><button class="btn small" id="tx-new">+ Movimiento</button></div>
      <div id="fin-tx">
        ${tx.length === 0 ? '<p class="empty-note">Sin movimientos este mes.</p>' : `
        <table class="simple"><thead><tr><th>Fecha</th><th>Detalle</th><th>Categoría</th><th style="text-align:right">Monto</th><th></th></tr></thead>
        <tbody>
          ${tx.map((t) => {
            const cat = state.finance.categories.find((c) => c.id === t.categoryId);
            return `<tr>
              <td>${fmtDate(t.date)}</td>
              <td>${esc(t.note || '—')}</td>
              <td>${t.type === 'in' ? '💵 Ingreso' : esc(cat?.name || 'Otros')}</td>
              <td style="text-align:right" class="${t.type === 'in' ? 'amount-in' : 'amount-out'}">${t.type === 'in' ? '+' : '−'}${fmtMoney(t.amount)}</td>
              <td><button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-tx-del="${t.id}">🗑️</button></td>
            </tr>`;
          }).join('')}
        </tbody></table>`}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>📈 Patrimonio neto en el tiempo</h2><button class="btn small" id="nw-new">+ Registro</button></div>
      <div style="height:230px"><canvas id="nw-chart"></canvas></div>
    </div>`;

  renderNetworthChart($('#nw-chart', el));

  /* --- eventos --- */
  $('#fin-month', el).addEventListener('change', (e) => {
    month = e.target.value || month;
    renderFinanceSection(el);
  });
  $('#tx-new', el).addEventListener('click', () => openTxForm(() => renderFinanceSection(el)));
  $('#sav-new', el).addEventListener('click', () => openSavingsForm(null, () => renderFinanceSection(el)));
  $('#fin-cats', el).addEventListener('click', () => openCategoriesForm(() => renderFinanceSection(el)));
  $('#nw-new', el).addEventListener('click', () => openNetworthForm(() => renderFinanceSection(el)));

  $('#fin-tx', el).addEventListener('click', async (e) => {
    const del = e.target.closest('[data-tx-del]');
    if (del && await confirmAsk('¿Borrar este movimiento?')) {
      state.finance.transactions = state.finance.transactions.filter((t) => t.id !== del.dataset.txDel);
      save();
      renderFinanceSection(el);
    }
  });

  $('#fin-savings', el).addEventListener('click', (e) => {
    const add = e.target.closest('[data-sav-add]');
    if (add) {
      const goal = state.finance.savingsGoals.find((g) => g.id === add.dataset.savAdd);
      openSavingsAddForm(goal, () => renderFinanceSection(el));
      return;
    }
    const edit = e.target.closest('[data-sav-edit]');
    if (edit) {
      const goal = state.finance.savingsGoals.find((g) => g.id === edit.dataset.savEdit);
      openSavingsForm(goal, () => renderFinanceSection(el));
    }
  });
}

/* ---------- Presupuesto ---------- */

function budgetHTML() {
  const spentByCat = {};
  for (const t of monthTx()) {
    if (t.type === 'out') spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + t.amount;
  }
  return state.finance.categories.map((c) => {
    const spent = spentByCat[c.id] || 0;
    const pct = c.limit > 0 ? Math.min(100, Math.round((spent / c.limit) * 100)) : 0;
    const over = c.limit > 0 && spent > c.limit;
    return `
      <div style="margin-bottom:0.7rem">
        <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.25rem">
          <span>${esc(c.name)}</span>
          <span style="${over ? 'color:var(--bad);font-weight:700' : 'color:var(--muted)'}">${fmtMoney(spent)}${c.limit ? ` / ${fmtMoney(c.limit)}` : ''}</span>
        </div>
        ${c.limit ? `<div class="progress"><div style="width:${pct}%;background:${over ? 'var(--bad)' : pct > 80 ? 'var(--warn)' : 'var(--ok)'}"></div></div>` : ''}
      </div>`;
  }).join('') || '<p class="empty-note">Sin categorías.</p>';
}

function openCategoriesForm(onSaved) {
  const cats = state.finance.categories;
  modal('Categorías y límites mensuales', `
    <div id="cf-list">
      ${cats.map((c) => `
        <div class="form-cols" style="margin-bottom:0.5rem" data-cat="${c.id}">
          <input type="text" class="cf-name" value="${esc(c.name)}">
          <input type="number" class="cf-limit" value="${c.limit || ''}" placeholder="Límite $ (opcional)" min="0">
        </div>`).join('')}
    </div>
    <button class="btn small ghost" id="cf-add">+ Agregar categoría</button>
    <div class="modal-actions"><button class="btn" id="cf-save">Guardar</button></div>`,
    (el, close) => {
      $('#cf-add', el).addEventListener('click', () => {
        const div = document.createElement('div');
        div.className = 'form-cols';
        div.style.marginBottom = '0.5rem';
        div.dataset.cat = uid();
        div.innerHTML = `<input type="text" class="cf-name" placeholder="Nombre"><input type="number" class="cf-limit" placeholder="Límite $ (opcional)" min="0">`;
        $('#cf-list', el).appendChild(div);
      });
      $('#cf-save', el).addEventListener('click', () => {
        const rows = el.querySelectorAll('[data-cat]');
        state.finance.categories = [...rows]
          .map((row) => ({
            id: row.dataset.cat,
            name: row.querySelector('.cf-name').value.trim(),
            limit: Number(row.querySelector('.cf-limit').value) || 0,
          }))
          .filter((c) => c.name);
        save();
        close();
        onSaved?.();
      });
    });
}

/* ---------- Movimientos ---------- */

function openTxForm(onSaved) {
  modal('Nuevo movimiento', `
    <div class="form-cols">
      <div class="form-row">
        <label>Tipo</label>
        <select id="tf-type">
          <option value="out">💸 Gasto</option>
          <option value="in">💵 Ingreso</option>
        </select>
      </div>
      <div class="form-row">
        <label>Monto</label>
        <input id="tf-amount" type="number" min="0" step="any" placeholder="0">
      </div>
    </div>
    <div class="form-cols">
      <div class="form-row">
        <label>Fecha</label>
        <input id="tf-date" type="date" value="${todayKey()}">
      </div>
      <div class="form-row">
        <label>Categoría</label>
        <select id="tf-cat">
          ${state.finance.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-row">
      <label>Detalle</label>
      <input id="tf-note" type="text" placeholder="Ej: Supermercado">
    </div>
    <div class="modal-actions"><button class="btn" id="tf-save">Guardar</button></div>`,
    (el, close) => {
      $('#tf-save', el).addEventListener('click', () => {
        const amount = Number($('#tf-amount', el).value);
        if (!amount || amount <= 0) return;
        state.finance.transactions.push({
          id: uid(),
          type: $('#tf-type', el).value,
          amount,
          date: $('#tf-date', el).value || todayKey(),
          categoryId: $('#tf-cat', el).value,
          note: $('#tf-note', el).value.trim(),
        });
        save();
        addXP('economica', XP_TRANSACTION, 'movimiento registrado');
        close();
        onSaved?.();
      });
    });
}

/* ---------- Metas de ahorro ---------- */

function savingsHTML() {
  const goals = state.finance.savingsGoals;
  if (!goals.length) return '<p class="empty-note">Creá tu primera meta de ahorro 🐷</p>';
  return goals.map((g) => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
    return `
      <div style="margin-bottom:0.9rem">
        <div style="display:flex;justify-content:space-between;font-size:0.87rem;margin-bottom:0.25rem;align-items:center">
          <span>${g.done ? '✅' : '🎯'} ${esc(g.name)}</span>
          <span style="display:flex;gap:0.25rem">
            ${g.done ? '' : `<button class="btn small ok" data-sav-add="${g.id}">+ Aportar</button>`}
            <button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-sav-edit="${g.id}">✏️</button>
          </span>
        </div>
        <div class="progress big"><div style="width:${pct}%;background:var(--c-economica)"></div></div>
        <div style="font-size:0.75rem;color:var(--muted);margin-top:0.2rem">${fmtMoney(g.saved)} de ${fmtMoney(g.target)} (${pct}%)</div>
      </div>`;
  }).join('');
}

function openSavingsForm(goal, onSaved) {
  const isNew = !goal;
  const g = goal || { name: '', target: 0, saved: 0 };
  modal(isNew ? 'Nueva meta de ahorro' : 'Editar meta de ahorro', `
    <div class="form-row"><label>Nombre</label><input id="sf-name" type="text" value="${esc(g.name)}" placeholder="Ej: Fondo de emergencia"></div>
    <div class="form-cols">
      <div class="form-row"><label>Objetivo $</label><input id="sf-target" type="number" min="1" value="${g.target || ''}"></div>
      <div class="form-row"><label>Ahorrado $</label><input id="sf-saved" type="number" min="0" value="${g.saved || 0}"></div>
    </div>
    <div class="modal-actions">
      ${isNew ? '' : '<button class="btn danger" id="sf-delete">Borrar</button>'}
      <button class="btn" id="sf-save">Guardar</button>
    </div>`,
    (el, close) => {
      $('#sf-save', el).addEventListener('click', () => {
        const name = $('#sf-name', el).value.trim();
        const target = Number($('#sf-target', el).value);
        if (!name || !target) return;
        const saved = Number($('#sf-saved', el).value) || 0;
        if (isNew) state.finance.savingsGoals.push({ id: uid(), name, target, saved, done: saved >= target });
        else Object.assign(goal, { name, target, saved, done: saved >= target });
        save();
        close();
        onSaved?.();
      });
      $('#sf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk('¿Borrar esta meta de ahorro?')) {
          state.finance.savingsGoals = state.finance.savingsGoals.filter((x) => x.id !== goal.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}

function openSavingsAddForm(goal, onSaved) {
  modal(`Aportar a “${esc(goal.name)}”`, `
    <div class="form-row"><label>Monto a sumar</label><input id="sa-amount" type="number" min="1" autofocus></div>
    <div class="modal-actions"><button class="btn ok" id="sa-save">Aportar 💪</button></div>`,
    (el, close) => {
      $('#sa-save', el).addEventListener('click', () => {
        const amount = Number($('#sa-amount', el).value);
        if (!amount || amount <= 0) return;
        goal.saved += amount;
        const completed = !goal.done && goal.saved >= goal.target;
        if (completed) goal.done = true;
        save();
        addXP('economica', XP_SAVINGS_ADD, 'aporte al ahorro');
        if (completed) addXP('economica', XP_SAVINGS_DONE, `¡meta “${goal.name.slice(0, 16)}” lograda! 🐷`);
        close();
        onSaved?.();
      });
    });
}

/* ---------- Patrimonio neto ---------- */

function openNetworthForm(onSaved) {
  modal('Registro de patrimonio', `
    <p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.8rem">
      Sacale una "foto" a tus finanzas: total de activos (ahorros, inversiones, bienes) y deudas.
    </p>
    <div class="form-row"><label>Fecha</label><input id="nw-date" type="date" value="${todayKey()}"></div>
    <div class="form-cols">
      <div class="form-row"><label>Activos $</label><input id="nw-assets" type="number" min="0" step="any"></div>
      <div class="form-row"><label>Deudas $</label><input id="nw-debts" type="number" min="0" step="any" value="0"></div>
    </div>
    <div class="modal-actions"><button class="btn" id="nw-save">Guardar</button></div>`,
    (el, close) => {
      $('#nw-save', el).addEventListener('click', () => {
        const assets = Number($('#nw-assets', el).value);
        if (isNaN(assets)) return;
        state.finance.networth.push({
          id: uid(),
          date: $('#nw-date', el).value || todayKey(),
          assets,
          debts: Number($('#nw-debts', el).value) || 0,
        });
        save();
        addXP('economica', XP_NETWORTH, 'patrimonio actualizado');
        close();
        onSaved?.();
      });
    });
}
