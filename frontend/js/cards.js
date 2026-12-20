function roomCard(r) {
  const roomImage = (room) => {
    const roomMap = {
      401: 'https://www.hotelborobudur.com/wp-content/uploads/2025/05/New-deluxe-suite-Edit-copy-scaled.jpg',
    }
    const map = {
      Standard:
        'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=1200&q=80',
      Deluxe: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
      Suite: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4?auto=format&fit=crop&w=1200&q=80',
      Presidential:
        'https://images.unsplash.com/photo-1505693314127-0d443867891c?auto=format&fit=crop&w=1200&q=80',
    }
    return roomMap[room.number] || map[room.type] || map.Standard
  }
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
  const menuImage = (item) => {
    const categoryMap = {
      Breakfast:
        'https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&w=1200&q=80',
      'Main Course':
        'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80',
      Breads: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80',
      Dessert:
        'https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=1200&q=80',
      Beverages:
        'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80',
      Starters: 'https://images.unsplash.com/photo-1543352634-99a5d6f0c7e1?auto=format&fit=crop&w=1200&q=80',
      Soups: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=80',
    }
    const itemMap = {
      'Masala Dosa': 'https://images.pexels.com/photos/5560763/pexels-photo-5560763.jpeg',

      'Idli Sambar': 'https://images.pexels.com/photos/4331489/pexels-photo-4331489.jpeg',

      Pongal:
        'https://imgs.search.brave.com/mmrmsgDS_c-r8UEqsnQYofYKdHYrDYE7B3URtbswR3w/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9zdGF0/aWMudG9paW1nLmNv/bS90aHVtYi8xMjY1/MTc0MDQuanBnP3Bo/b3RvaWQ9MTI2NTE3/NDA0JmltZ3NpemU9/MTMxMzgyMiZ3aWR0/aD02MDAmaGVpZ2h0/PTMzNSZyZXNpemVt/b2RlPTc1',

      'Aloo Paratha': '../assets/aloo-paratha.jpg',

      'Tomato Soup':
        'https://www.indianhealthyrecipes.com/wp-content/uploads/2022/11/tomato-soup-recipe-500x375.jpg',

      'Sweet Corn Soup':
        'https://healthylivingjames.co.uk/wp-content/uploads/2025/03/Chicken-and-Sweetcorn-Soup-Square.jpg',

      'Paneer Tikka':
        'https://www.indianveggiedelight.com/wp-content/uploads/2021/08/air-fryer-paneer-tikka-featured.jpg',

      'Chicken 65': 'https://aromaticessence.co/wp-content/uploads/2017/06/IMG_0609.jpg',

      'Veg Biryani':
        'https://imgs.search.brave.com/clgaYaILxzuVxyJ_WU3M7nAshWD1_72cXa9PG1727JI/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly93d3cu/c2h1dHRlcnN0b2Nr/LmNvbS9pbWFnZS1w/aG90by92ZWctYmly/eWFuaS1wdWxhdi1m/cmllZC1yaWNlLTI2/MG53LTE5MzkzOTYw/NzUuanBn',

      'Chicken Biryani':
        'https://imgs.search.brave.com/LX2z-Hj5NorKOQS-dn6cZE-dTgIIKqVMQBjgqPeQurM/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly90My5m/dGNkbi5uZXQvanBn/LzIwLzA0LzIxLzcw/LzM2MF9GXzIwMDQy/MTcwNDRfd0xTQVls/T09Fa1BscjFSdmJ4/M1VxMjlZQ2dMa0tj/RWguanBn',

      'Butter Chicken': '../assets/butter-chicken.webp',

      'Paneer Butter Masala':
        'https://imgs.search.brave.com/6ti4l1i8_7-zOZNTTLSNqht1PvEtB5lmJFymg6YuS4g/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly93d3cu/aW5kaWFuaGVhbHRo/eXJlY2lwZXMuY29t/L3dwLWNvbnRlbnQv/dXBsb2Fkcy8yMDIz/LzA3L3BhbmVlci1i/dXR0ZXItbWFzYWxh/LXJlY2lwZS5qcGc',

      'Dal Tadka':
        'https://imgs.search.brave.com/St4BhI2MJUG60ONIatynMLM4vQaS6RZUzQM1aQVZP_M/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly9nbGVi/ZWtpdGNoZW4uY29t/L3dwLWNvbnRlbnQv/dXBsb2Fkcy8yMDE5/LzA1L2RhbHRhZGth/Y2xvc2V1cC5qcGc',
      'Fish Curry': '../assets/fish-curry.jpg',

      'Gulab Jamun':
        'https://imgs.search.brave.com/84zbZ9nMabdLcC0eA0zLejX0xwCVJ1bbV0HmyM8lclY/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly90YWxv/ZGZvb2RzLmNvbS9j/ZG4vc2hvcC9maWxl/cy9HdWxhYl9KYW11/bl9OZXdfQ3JlYXRp/dmVfSW1hZ2UucG5n/P3Y9MTc3NDUzMTE2/OA',

      Brownie: 'https://i.pinimg.com/736x/22/d0/2c/22d02c3cbb0b2ba46f0089b6c94821fa.jpg',

      Kulfi: 'https://www.sharmispassions.com/wp-content/uploads/2014/05/mango-kulfi7.jpg',

      'Fresh Lime Soda': 'https://gunjanchopra.com/content/images/2022/08/FI-2.jpg',

      'Masala Chai':
        'https://instacuppastore.com/cdn/shop/articles/blog-authentic-chai-recipe-morning-routine-cover_5b49c9b2-eef8-4268-bab7-3c52fff3eb49.jpg?v=1775497167',

      'Mango Lassi': '../assets/mango-lassi.jpg',

      'Cold Coffee':
        'https://images.unsplash.com/photo-1481391032119-d89fee407e44?auto=format&fit=crop&w=1200&q=80',

      Naan: 'https://imgs.search.brave.com/VnbYyhwQYfrS8KgmMGu5MChfbiq-kMTUI-ctNgtxqD0/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly90My5m/dGNkbi5uZXQvanBn/LzE1LzU1LzkwLzkw/LzM2MF9GXzE1NTU5/MDkwOTVfTGhXZFR1/Y09KM0RpN1hObDdL/VmxoQjg0T2M0U3lu/OHAuanBn',

      'Butter Roti': 'https://orders.popskitchen.in/storage/2024/09/image-62.png',

      Samosa: 'https://c.ndtvimg.com/2023-03/0m65kep_samosa_625x300_10_March_23.jpg',

      'Spring Roll': 'https://www.elmundoeats.com/wp-content/uploads/2024/02/Crispy-spring-rolls.jpg',

      Roti: 'https://imgs.search.brave.com/8fRtR5s-oXmCNA3kbrBN9_J8LNo3KXZO3zpk-fZKCzU/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly93d3cu/c2ltcGx5cmVjaXBl/cy5jb20vdGhtYi9X/ajc0MEh0dTN6ODdq/a29Lcy03RE1qSlln/c1U9LzE1MDB4MC9m/aWx0ZXJzOm5vX3Vw/c2NhbGUoKTptYXhf/Ynl0ZXMoMTUwMDAw/KTpzdHJpcF9pY2Mo/KTpmb3JtYXQod2Vi/cCkvU2ltcGx5LVJl/Y2lwZXMtUm90aS1N/RVRIT0QtMjAtYTU3/MmM1Y2NiMTY0NGFj/NGI3ZmJjNzgzM2Ix/MzlmNzEuanBn',
    }
    if (itemMap[item.name]) {
      const fallback = categoryMap[item.category] || categoryMap.Starters
      return { primary: itemMap[item.name], fallback }
    }

    const primary =
      categoryMap[item.category] ||
      'https://images.unsplash.com/photo-1543352634-99a5d6f0c7e1?auto=format&fit=crop&w=1200&q=80'
    return { primary, fallback: primary }
  }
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
  const icon = { available: '🟢', occupied: '🔴', reserved: '🟡' }
  return `
    <div class="table-card ${t.status}">
      <div style="font-size:1.5rem;">${icon[t.status] || '⚪'}</div>
      <div class="table-num">T${esc(t.number)}</div>
      <div class="table-cap">${t.capacity} seats · ${esc(t.section)}</div>
      <div style="margin-top:10px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
        ${role() === 'desk' ? '' : btn(t.status === 'available' ? 'Take order' : 'View orders', 'table-order', 'mini', t.number)}${page === 'tables' ? manage(t) : ''}

      </div>
    </div>`
}
