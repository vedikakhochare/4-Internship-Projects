export type Document = {
  id: string;
  title: string;
  department: string;
  text: string;
};

/** The only facts this agent is allowed to use. */
export const documents: Document[] = [
  {
    id: "library-hours",
    title: "Main Library hours",
    department: "Library",
    text: "Main Library hours are Monday through Thursday 8:00 a.m. to 11:00 p.m., Friday 8:00 a.m. to 6:00 p.m., Saturday 10:00 a.m. to 6:00 p.m., and Sunday 12:00 p.m. to 8:00 p.m. The library is closed on university holidays.",
  },
  {
    id: "library-rooms",
    title: "Library study rooms",
    department: "Library",
    text: "Study rooms can be reserved for up to 3 hours on the library website. A reservation needs a group of 2 or more students. Walk-in use is allowed when a room is free, and the group must leave when a reservation starts.",
  },
  {
    id: "registrar-add-drop",
    title: "Add and drop deadline",
    department: "Registrar",
    text: "Students may add or drop a course through the end of the second week of the term in the student portal. After the second week, a course change is a withdrawal and needs a withdrawal form from the Registrar.",
  },
  {
    id: "registrar-transcripts",
    title: "Official transcripts",
    department: "Registrar",
    text: "An official transcript costs $10. The Registrar sends it in 3 business days. Order it in the Registrar portal. Unofficial transcripts are free in the student portal.",
  },
  {
    id: "housing-guests",
    title: "Residence hall guest policy",
    department: "Housing",
    text: "A resident may host one overnight guest for up to two consecutive nights. The guest must be signed in at the front desk and must leave by 10:00 a.m. on the third day. Guests under 18 are not allowed overnight.",
  },
  {
    id: "housing-move-in",
    title: "Fall move-in",
    department: "Housing",
    text: "Fall move-in is the Saturday before classes begin, from 9:00 a.m. to 5:00 p.m. Bring a photo ID. Early move-in needs written approval from Housing and is not available on Friday.",
  },
  {
    id: "it-password",
    title: "Password reset",
    department: "IT Help Desk",
    text: "Reset a student password at password.campus.edu, or visit the IT Help Desk in Hall 12, room 104. Bring a student ID. The desk is open Monday through Friday, 9:00 a.m. to 5:00 p.m.",
  },
  {
    id: "it-wifi",
    title: "Campus Wi-Fi",
    department: "IT Help Desk",
    text: "The campus Wi-Fi network name is CampusNet. Sign in with your student email and password. Guest Wi-Fi is CampusGuest and lasts 24 hours after a host registers the device at the IT Help Desk.",
  },
];
