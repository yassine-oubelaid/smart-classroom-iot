/* Accès lecture seule aux tables déjà utilisées par Smart Classroom. */
(function(){
  "use strict";
  const SC=window.SCDisplay;
  const check = r => {if(r.error) throw r.error; return r.data||[];};
  SC.api={
    async authorizeViewer(){
      const {data:userData,error:userError}=await SC.client.auth.getUser();
      if(userError||!userData?.user) return false;
      const {data,error}=await SC.client.from("dashboard_viewers").select("user_id").eq("user_id",userData.user.id).maybeSingle();
      if(error) throw Error("Vérification du compte de consultation impossible : "+error.message);
      return Boolean(data);
    },
    async fetchAll(){
      if(!SC.client) throw Error("Supabase non configuré.");
      const [rooms,students,teachers,subjects,sessions]=await Promise.all([
        SC.client.from("classrooms").select("id,name,capacity").eq("name",SC.options.room),
        SC.client.from("students").select("id,full_name,student_number,is_active"),
        SC.client.from("teachers").select("id,full_name"),
        SC.client.from("subjects").select("id,name"),
        SC.client.from("class_sessions").select("id,classroom_id,subject_id,teacher_id,day_of_week,start_time,end_time")
      ]);
      const room=check(rooms)[0];
      if(!room) throw Error("Salle B12 introuvable ou non autorisée.");
      const studentRows=check(students), teacherRows=check(teachers), subjectRows=check(subjects), sessionRows=check(sessions);
      const today=SC.dateParts().date;
      const matching=sessionRows.filter(s=>String(s.classroom_id)===String(room.id));
      const ids=matching.map(s=>s.id);
      const requests=[
        SC.client.from("classroom_environment").select("temperature,humidity,measured_at").eq("classroom_id",room.id).order("measured_at",{ascending:false}).limit(1)
      ];
      if(ids.length) requests.push(SC.client.from("attendance").select("student_id,session_id,entry_time,exit_time").eq("session_date",today).in("session_id",ids).is("exit_time",null));
      const readings=await Promise.all(requests);
      // Si le capteur n'est pas encore connecté, afficher un avertissement sans bloquer le dashboard.
      const sensorError=readings[0].error?.message||null;
      const environment=sensorError?null:(readings[0].data?.[0]||null);
      const openAttendance=ids.length?check(readings[1]):[];
      return {room,students:studentRows,teachers:teacherRows,subjects:subjectRows,sessions:matching,openAttendance,environment,sensorError};
    }
  };
})();
