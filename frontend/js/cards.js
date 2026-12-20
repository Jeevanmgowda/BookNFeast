function roomCard(r) {
  const colorMap = { available: 'badge-green', occupied: 'badge-red', maintenance: 'badge-yellow' }
  const dotMap = { available: '#10b981', occupied: '#ef4444', maintenance: '#f5c842' }
  return `
    <div class="room-card">
      <div class="room-photo" style="background-image:url('${roomImage(r)}');"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
        <div class="room-number">🛏 ${esc(r.number)}</div>
        <span class="badge ${colorMap[r.status] || 'badge-gray'}">${r.status}</span>
      </div>
      <div class="room-type">${esc(r.type)} · Floor ${esc(r.floor || '—')} · ${r.capacity} pax</div>
      <div class="room-price">${money(r.pricePerNight)}/night</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:8px;">${esc(r.amenities)}</div>
      <div class="room-actions">

        ${manager() && r.status !== 'occupied' ? btn(r.status === 'available' ? 'Maintenance' : 'Enable', 'toggle', 'mini', r.id) : ''}${manage(r)}

      </div>
    </div>`
}

function menuCard(m) {
  const { primary, fallback } = menuImage(m)
  return `
    <div class="menu-card">
      <div class="menu-photo" style="background-image:url('${primary}'), url('${fallback}');"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <div class="menu-item-name">${esc(m.name)}</div>
          <div class="menu-item-cat">${esc(m.category)}</div>
        </div>
        <span class="badge ${m.available ? 'badge-green' : 'badge-red'}">${m.available ? 'Available' : 'Unavailable'}</span>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin:6px 0;">${esc(m.description)}</div>
      <div class="menu-item-price">${money(m.price)}</div>
      <div class="menu-card-actions">

        ${manager() ? btn(m.available ? 'Mark Unavail' : 'Mark Avail', 'toggle', 'mini', m.id) : ''}${manage(m)}

      </div>
    </div>`
}

function tableCard(t) {
  const label = { available: 'Available', occupied: 'Occupied', reserved: 'Reserved ' + (t.reservedAt || ''), maintenance: 'Maintenance' }
  const order = t.status === 'maintenance' || role() === 'desk' ? '' : btn(t.status === 'occupied' ? 'View orders' : 'Take order', 'table-order', 'mini', t.number)
  // Managers switch a free table into maintenance and back, like rooms.
  const service = manager() && page === 'tables' && ['available', 'maintenance'].includes(t.status) ? btn(t.status === 'available' ? 'Maintenance' : 'Enable', 'toggle', 'mini', t.id) : ''
  return `
    <div class="table-card ${t.status}">
      <span class="table-state state-${t.status}">${esc(label[t.status] || t.status)}</span>
      <div class="table-num">T${esc(t.number)}</div>
      <div class="table-cap">${t.capacity} seats · ${esc(t.section)}</div>
      <div style="margin-top:10px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
        ${order}${service}${page === 'tables' ? manage(t) : ''}

      </div>
    </div>`
}
