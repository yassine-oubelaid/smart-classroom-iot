
/* Présentation en lecture seule : séance, compte à rebours, présences, DHT22. */
(function(){
  "use strict";

  const SC = window.SCDisplay;
  const el = id => document.getElementById(id);
  const two = n => String(n).padStart(2, "0");

  SC.dateParts = () => {
    const items = new Intl.DateTimeFormat("en-US", {
      timeZone: SC.options.timezone,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());

    const p = type =>
      items.find(i => i.type === type)?.value || "";

    const day = {
      Sun: 0, Mon: 1, Tue: 2, Wed: 3,
      Thu: 4, Fri: 5, Sat: 6
    }[p("weekday")];

    return {
      date: `${p("year")}-${p("month")}-${p("day")}`,
      day,
      seconds:
        Number(p("hour")) * 3600 +
        Number(p("minute")) * 60 +
        Number(p("second")),
      clock: `${p("hour")}:${p("minute")}:${p("second")}`
    };
  };

  const secs = t => {
    const [h = 0, m = 0, s = 0] =
      String(t || "").split(":").map(Number);
    return h * 3600 + m * 60 + s;
  };

  const time = t => String(t || "—").slice(0, 5);

  const padDuration = x => {
    x = Math.max(0, Math.floor(x));
    return `${two(Math.floor(x / 3600))}:${two(Math.floor(x % 3600 / 60))}:${two(x % 60)}`;
  };

  const dateTime = d => {
    if (!d) return "—";
    const t = new Date(d);
    return Number.isNaN(t.getTime())
      ? "—"
      : new Intl.DateTimeFormat("fr-FR", {
          timeZone: SC.options.timezone,
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        }).format(t);
  };

  function fill(id, value) {
    el(id).textContent = String(value ?? "—");
  }

  function currentSession(list, now) {
    const active = list.filter(
      s =>
        Number(s.day_of_week) === now.day &&
        secs(s.start_time) <= now.seconds &&
        now.seconds < secs(s.end_time)
    );

    return {
      session: active[0] || null,
      conflict: active.length > 1
    };
  }

  function nextSession(list, now) {
    const ordered = list
      .map(s => {
        let d =
          (Number(s.day_of_week) - now.day + 7) % 7;

        if (d === 0 && secs(s.start_time) <= now.seconds) {
          d = 7;
        }

        return {
          s,
          delta:
            d * 86400 +
            secs(s.start_time) -
            now.seconds
        };
      })
      .sort((a, b) => a.delta - b.delta);

    return ordered[0]?.s || null;
  }

  let endSeconds = null;

  SC.dashboard = {

    tick() {
      const now = SC.dateParts();

      fill(
        "now-clock",
        `Heure locale (Maroc) : ${now.clock}`
      );

      if (endSeconds !== null) {
        fill(
          "countdown",
          padDuration(endSeconds - now.seconds)
        );
      }
    },

    render(data) {
      const now = SC.dateParts();

      const { session, conflict } =
        currentSession(data.sessions, now);

      const next = nextSession(data.sessions, now);

      const name = (list, id, field) =>
        list.find(
          x => String(x.id) === String(id)
        )?.[field] || "—";

      // ========================================
      // CORRECTION : PRESENCE INDEPENDANTE
      // DE LA SEANCE ACTIVE
      // ========================================

      // Un étudiant reste présent tant que
      // sa sortie RFID n'est pas enregistrée.
      // La fin de séance ne vide plus la liste.
      //
      // openAttendance doit contenir toutes
      // les entrées ouvertes de cette salle,
      // y compris celles des séances terminées.

      const present = (data.openAttendance || [])
        .filter(a => a.exit_time == null);

      // ========================================
      // INFORMATIONS DES ETUDIANTS
      // ========================================

      const studentsById = new Map(
        data.students.map(
          s => [String(s.id), s]
        )
      );

      const enrolled = data.students.filter(
        s => s.is_active === true
      ).length;

      fill("registered-count", enrolled);

      fill("present-count", present.length);

      fill(
        "absent-count",
        Math.max(0, enrolled - present.length)
      );

      fill(
        "capacity-count",
        data.room.capacity ?? "—"
      );

      fill(
        "attendance-label",
        `${present.length} étudiant(s)`
      );

      // ========================================
      // TABLEAU DES ETUDIANTS PRESENTS
      // ========================================

      const body = el("attendance-body");
      body.replaceChildren();

      if (!present.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");

        td.colSpan = 3;
        td.className = "empty";

        td.textContent =
          "Aucun étudiant actuellement présent dans la salle.";

        tr.append(td);
        body.append(tr);

      } else {
        for (const p of present) {
          const s = studentsById.get(
            String(p.student_id)
          );

          const tr = document.createElement("tr");

          for (const txt of [
            s?.full_name || "Étudiant inconnu",
            s?.student_number || "—",
            dateTime(p.entry_time)
          ]) {
            const td = document.createElement("td");
            td.textContent = txt;
            tr.append(td);
          }

          body.append(tr);
        }
      }

      // ========================================
      // INFORMATIONS DE LA SEANCE
      // ========================================

      fill(
        "session-badge",
        conflict
          ? "Conflit horaire"
          : session
            ? "En cours"
            : "Hors séance"
      );

      fill(
        "subject",
        conflict
          ? "Plusieurs séances simultanées"
          : session
            ? name(
                data.subjects,
                session.subject_id,
                "name"
              )
            : "Aucune séance en cours"
      );

      fill(
        "teacher",
        session
          ? name(
              data.teachers,
              session.teacher_id,
              "full_name"
            )
          : "—"
      );

      fill(
        "start-time",
        session ? time(session.start_time) : "—"
      );

      fill(
        "end-time",
        session ? time(session.end_time) : "—"
      );

      endSeconds = session
        ? secs(session.end_time)
        : null;

      fill(
        "countdown",
        session
          ? padDuration(endSeconds - now.seconds)
          : "--:--:--"
      );

      const dayNames = [
        "Dimanche",
        "Lundi",
        "Mardi",
        "Mercredi",
        "Jeudi",
        "Vendredi",
        "Samedi"
      ];

      fill(
        "next-session",
        next
          ? `Prochaine séance : ${dayNames[Number(next.day_of_week)]} ${time(next.start_time)} — ${name(data.subjects, next.subject_id, "name")}`
          : "Prochaine séance : aucune séance programmée"
      );

      // ========================================
      // MESURES DHT22
      // ========================================

      if (data.environment) {
        const r = data.environment;

        fill(
          "temperature",
          Number.isFinite(Number(r.temperature))
            ? Number(r.temperature).toFixed(1)
            : "—"
        );

        fill(
          "humidity",
          Number.isFinite(Number(r.humidity))
            ? Number(r.humidity).toFixed(1)
            : "—"
        );

        fill(
          "sensor-measured-at",
          `Mesure du ${dateTime(r.measured_at)}`
        );

        const age =
          Date.now() - new Date(r.measured_at).getTime();

        fill(
          "sensor-status",
          Number.isFinite(age) && age > 120000
            ? "Attention : dernière mesure ancienne (> 2 min)"
            : "Dernière mesure reçue"
        );

      } else {
        fill("temperature", "—");
        fill("humidity", "—");

        fill(
          "sensor-measured-at",
          "En attente de données DHT22"
        );

        fill(
          "sensor-status",
          data.sensorError
            ? `Données non disponibles : ${data.sensorError}`
            : "Aucune mesure enregistrée"
        );
      }

      fill(
        "last-refresh",
        `Dernière mise à jour : ${now.clock}`
      );

      this.tick();
    }
  };
})();