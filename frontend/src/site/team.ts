export interface TeamMember {
  name: string;
  initials: string;
  role: string;
  linkedin: string;
  tone: "blue" | "teal";
  photo: string;
  /** CSS object-position that keeps the face in frame when cropped. */
  photoPosition: string;
  bio: string;
  focus: string[];
}

export const team: TeamMember[] = [
  {
    name: "Chandu Siripi",
    initials: "CS",
    role: "Project Lead",
    linkedin: "https://www.linkedin.com/in/siripi-chandu/",
    tone: "blue",
    photo: "/images/team/chandu-siripi.jpg",
    photoPosition: "50% 28%",
    bio: "Chandu leads DecisionTwin AI's product direction: framing the retail decision problem, shaping the business scenarios and constraints, and making sure every number the platform shows answers a question a real merchant would ask.",
    focus: ["Product vision", "Business modelling", "Roadmap & delivery"],
  },
  {
    name: "Hemanth Kondakinda",
    initials: "HK",
    role: "Developer",
    linkedin: "https://www.linkedin.com/in/hemanthkon/",
    tone: "teal",
    photo: "/images/team/hemanth-kondakinda.jpg",
    photoPosition: "48% 30%",
    bio: "Hemanth engineered the platform end to end: the Python data pipeline and forecasting experiments, the Monte Carlo and optimization engines, the React and TypeScript dashboard, and its deployment on AWS Amplify.",
    focus: ["Data & ML pipeline", "Simulation engines", "Frontend & AWS"],
  },
];
