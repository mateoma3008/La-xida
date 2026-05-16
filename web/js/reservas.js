// reservas.js — Calendario visual + lógica de reserva

(function () {
  'use strict';

  // ── Estado ──────────────────────────────────────────────
  var state = {
    viewYear:    new Date().getFullYear(),
    viewMonth:   new Date().getMonth(),
    selectedDate: null,   // Date object
    selectedSlot: null,   // "HH:MM"
    personas:    2
  };

  // ── Horarios por día (0=Dom, 1=Lun, 2=Mar … 6=Sáb) ────
  var CLOSED_DAY = 1; // lunes

  var SLOTS = {
    0: ['13:15','13:30','13:45','14:00','14:15','14:30','14:45','15:00','15:30','16:00','16:30'],
    2: ['13:30','14:00','14:30','15:00','15:30','16:00','20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30'],
    3: ['13:30','14:00','14:30','15:00','15:30','16:00','20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30'],
    4: ['13:30','14:00','14:30','15:00','15:30','16:00','20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30'],
    5: ['13:15','13:30','14:00','14:30','15:00','15:30','16:00','20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30','00:00'],
    6: ['13:15','13:30','14:00','14:30','15:00','15:30','16:00','20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30','00:00']
  };

  var MONTH_NAMES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var DAY_NAMES   = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

  // ── Refs DOM ────────────────────────────────────────────
  var calGrid       = document.getElementById('calGrid');
  var calLabel      = document.getElementById('calMonthLabel');
  var calPrev       = document.getElementById('calPrev');
  var calNext       = document.getElementById('calNext');
  var slotsGrid     = document.getElementById('slotsGrid');
  var slotsLabel    = document.getElementById('slotsLabel');
  var personasVal   = document.getElementById('personasVal');
  var personasMinus = document.getElementById('personasMinus');
  var personasPlus  = document.getElementById('personasPlus');
  var personasInput = document.getElementById('numPersonas');

  var sumFecha    = document.getElementById('sum-fecha');
  var sumHora     = document.getElementById('sum-hora');
  var sumPersonas = document.getElementById('sum-personas-val');
  var sumNombre   = document.getElementById('sum-nombre');
  var sumNombreV  = document.getElementById('sum-nombre-val');

  var rvErrors    = document.getElementById('rvErrors');
  var rvSubmit    = document.getElementById('rvSubmit');
  var rvModal     = document.getElementById('rvModal');
  var rvModalMsg  = document.getElementById('rvModalMsg');

  var inputNombre  = document.getElementById('nombre');
  var inputTel     = document.getElementById('telefono');
  var inputEmail   = document.getElementById('email');
  var inputNotas   = document.getElementById('notas');

  // ── Helpers ─────────────────────────────────────────────
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function formatDateLong(d) {
    return DAY_NAMES[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTH_NAMES[d.getMonth()] + ' de ' + d.getFullYear();
  }

  function isClosed(dayOfWeek)  { return dayOfWeek === CLOSED_DAY; }
  function isPast(date) {
    var today = new Date();
    today.setHours(0,0,0,0);
    return date < today;
  }
  function isToday(date) {
    var today = new Date();
    return date.getFullYear() === today.getFullYear() &&
           date.getMonth()    === today.getMonth()    &&
           date.getDate()     === today.getDate();
  }

  // ── Renderizar calendario ────────────────────────────────
  function renderCalendar() {
    var y = state.viewYear;
    var m = state.viewMonth;

    calLabel.textContent = MONTH_NAMES[m] + ' ' + y;

    var firstDay = new Date(y, m, 1).getDay(); // 0=Dom
    // Convertir a lunes-primero (0=Lun, 6=Dom)
    var startOffset = (firstDay + 6) % 7;
    var daysInMonth = new Date(y, m + 1, 0).getDate();

    calGrid.innerHTML = '';

    // Celdas vacías iniciales
    for (var i = 0; i < startOffset; i++) {
      var empty = document.createElement('div');
      empty.className = 'rv-cal__day rv-cal__day--empty';
      empty.setAttribute('aria-hidden', 'true');
      calGrid.appendChild(empty);
    }

    for (var d = 1; d <= daysInMonth; d++) {
      var date = new Date(y, m, d);
      var dow  = date.getDay();
      var cell = document.createElement('div');
      cell.className = 'rv-cal__day';
      cell.textContent = d;
      cell.setAttribute('role', 'gridcell');

      if (isPast(date)) {
        cell.classList.add('rv-cal__day--past');
        cell.setAttribute('aria-disabled', 'true');
        cell.setAttribute('aria-label', d + ' no disponible');
      } else if (isClosed(dow)) {
        cell.classList.add('rv-cal__day--closed');
        cell.setAttribute('aria-disabled', 'true');
        cell.setAttribute('aria-label', d + ' cerrado');
      } else {
        cell.setAttribute('aria-label', formatDateLong(date));
        cell.setAttribute('tabindex', '0');
        if (isToday(date)) cell.classList.add('rv-cal__day--today');
        if (state.selectedDate &&
            state.selectedDate.getFullYear() === y &&
            state.selectedDate.getMonth()    === m &&
            state.selectedDate.getDate()     === d) {
          cell.classList.add('rv-cal__day--selected');
          cell.setAttribute('aria-selected', 'true');
        }
        cell.addEventListener('click', onDayClick.bind(null, date));
        cell.addEventListener('keydown', function(e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.currentTarget.click();
          }
        });
      }
      calGrid.appendChild(cell);
    }
  }

  // ── Seleccionar día ──────────────────────────────────────
  function onDayClick(date) {
    state.selectedDate = date;
    state.selectedSlot = null;
    renderCalendar();
    renderSlots();
    updateSummary();
  }

  // ── Renderizar slots de hora ─────────────────────────────
  function renderSlots() {
    slotsGrid.innerHTML = '';
    if (!state.selectedDate) {
      slotsLabel.textContent = 'Selecciona primero una fecha';
      return;
    }
    var dow   = state.selectedDate.getDay();
    var slots = SLOTS[dow] || [];
    slotsLabel.textContent = 'Horarios disponibles para el ' + state.selectedDate.getDate() + ' de ' + MONTH_NAMES[state.selectedDate.getMonth()];

    if (slots.length === 0) {
      slotsLabel.textContent = 'Sin disponibilidad para este día';
      return;
    }

    // Separar comida y cena
    var comida = slots.filter(function(s) { return parseInt(s.split(':')[0]) < 17; });
    var cena   = slots.filter(function(s) { return parseInt(s.split(':')[0]) >= 17; });

    if (comida.length > 0) {
      var labelC = document.createElement('p');
      labelC.className = 'rv-slots-section';
      labelC.textContent = 'Comida';
      slotsGrid.appendChild(labelC);
      comida.forEach(function(s) { slotsGrid.appendChild(makeSlot(s)); });
    }
    if (cena.length > 0) {
      var labelN = document.createElement('p');
      labelN.className = 'rv-slots-section';
      labelN.textContent = 'Cena';
      slotsGrid.appendChild(labelN);
      cena.forEach(function(s) { slotsGrid.appendChild(makeSlot(s)); });
    }
  }

  function makeSlot(time) {
    var btn = document.createElement('button');
    btn.className = 'rv-slot';
    if (state.selectedSlot === time) btn.classList.add('selected');
    btn.textContent = time;
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Reservar a las ' + time);
    btn.addEventListener('click', function() {
      state.selectedSlot = time;
      slotsGrid.querySelectorAll('.rv-slot').forEach(function(s) { s.classList.remove('selected'); });
      btn.classList.add('selected');
      updateSummary();
    });
    return btn;
  }

  // ── Actualizar resumen ───────────────────────────────────
  function updateSummary() {
    // Fecha
    var fechaEl = sumFecha.querySelector('.rv-summary__val');
    if (state.selectedDate) {
      fechaEl.textContent = formatDateLong(state.selectedDate);
      fechaEl.classList.remove('rv-summary__val--empty');
    } else {
      fechaEl.textContent = 'Sin fecha';
      fechaEl.classList.add('rv-summary__val--empty');
    }

    // Hora
    var horaEl = sumHora.querySelector('.rv-summary__val');
    if (state.selectedSlot) {
      horaEl.textContent = state.selectedSlot + 'h';
      horaEl.classList.remove('rv-summary__val--empty');
    } else {
      horaEl.textContent = 'Sin hora';
      horaEl.classList.add('rv-summary__val--empty');
    }

    // Personas
    sumPersonas.textContent = state.personas + ' ' + (state.personas === 1 ? 'persona' : 'personas');

    // Nombre (live update)
    var n = inputNombre ? inputNombre.value.trim() : '';
    if (n) {
      sumNombre.style.display = 'flex';
      sumNombreV.textContent = n;
    } else {
      sumNombre.style.display = 'none';
    }
  }

  // ── Navegación mes ───────────────────────────────────────
  calPrev.addEventListener('click', function() {
    state.viewMonth--;
    if (state.viewMonth < 0) { state.viewMonth = 11; state.viewYear--; }
    renderCalendar();
  });
  calNext.addEventListener('click', function() {
    state.viewMonth++;
    if (state.viewMonth > 11) { state.viewMonth = 0; state.viewYear++; }
    renderCalendar();
  });

  // ── Personas ────────────────────────────────────────────
  personasMinus.addEventListener('click', function() {
    if (state.personas > 1) {
      state.personas--;
      personasVal.textContent = state.personas;
      personasInput.value     = state.personas;
      updateSummary();
    }
  });
  personasPlus.addEventListener('click', function() {
    if (state.personas < 20) {
      state.personas++;
      personasVal.textContent = state.personas;
      personasInput.value     = state.personas;
      updateSummary();
    }
  });

  // ── Nombre live ─────────────────────────────────────────
  if (inputNombre) inputNombre.addEventListener('input', updateSummary);

  // ── Validar ─────────────────────────────────────────────
  function validate() {
    var errors = [];
    if (!state.selectedDate) errors.push('Por favor, selecciona una fecha en el calendario.');
    if (!state.selectedSlot) errors.push('Por favor, elige una hora de llegada.');
    var nombre = inputNombre ? inputNombre.value.trim() : '';
    if (!nombre) errors.push('Introduce tu nombre para la reserva.');
    var tel = inputTel ? inputTel.value.trim() : '';
    if (!tel) errors.push('Introduce un teléfono de contacto.');
    return errors;
  }

  function showErrors(errs) {
    if (errs.length === 0) { rvErrors.classList.remove('show'); return; }
    rvErrors.innerHTML = errs.map(function(e) { return '• ' + e; }).join('<br/>');
    rvErrors.classList.add('show');
    rvErrors.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ── Enviar (genera mensaje WhatsApp) ────────────────────
  rvSubmit.addEventListener('click', function() {
    var errors = validate();
    if (errors.length > 0) { showErrors(errors); return; }
    rvErrors.classList.remove('show');

    // Limpiar errores visuales
    [inputNombre, inputTel].forEach(function(el) { if (el) el.classList.remove('error'); });

    var nombre = inputNombre.value.trim();
    var tel    = inputTel.value.trim();
    var email  = inputEmail ? inputEmail.value.trim() : '';
    var notas  = inputNotas ? inputNotas.value.trim() : '';

    var fechaStr = formatDateLong(state.selectedDate);

    // Construir mensaje para WhatsApp
    var msg = '¡Hola! Me gustaría reservar una mesa en La Xida.\n\n'
      + '📅 Fecha: ' + fechaStr + '\n'
      + '🕐 Hora: ' + state.selectedSlot + 'h\n'
      + '👥 Personas: ' + state.personas + '\n'
      + '👤 Nombre: ' + nombre + '\n'
      + '📞 Teléfono: ' + tel
      + (email  ? '\n✉️ Email: ' + email : '')
      + (notas  ? '\n💬 Petición especial: ' + notas : '')
      + '\n\nGracias.';

    var waURL = 'https://wa.me/34677709978?text=' + encodeURIComponent(msg);

    // Mostrar modal
    rvModalMsg.textContent = 'Tu solicitud para el ' + fechaStr + ' a las ' + state.selectedSlot + 'h para ' + state.personas + ' ' + (state.personas === 1 ? 'persona' : 'personas') + ' ha sido preparada. Se abrirá WhatsApp para confirmar tu reserva con el restaurante.';
    rvModal.hidden = false;
    document.body.style.overflow = 'hidden';

    // Abrir WhatsApp tras un momento
    setTimeout(function() { window.open(waURL, '_blank', 'noopener,noreferrer'); }, 800);
  });

  // Cerrar modal con click fuera
  rvModal.addEventListener('click', function(e) {
    if (e.target === rvModal) {
      rvModal.hidden = true;
      document.body.style.overflow = '';
    }
  });

  // Añadir estilos dinámicos para rv-slots-section
  var style = document.createElement('style');
  style.textContent = '.rv-slots-section{width:100%;font-size:0.68rem;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:var(--suave);margin:0.6rem 0 0.3rem;padding-bottom:0.2rem;border-bottom:1px solid rgba(0,0,0,0.06);}';
  document.head.appendChild(style);

  // ── Init ────────────────────────────────────────────────
  renderCalendar();
  updateSummary();

})();
