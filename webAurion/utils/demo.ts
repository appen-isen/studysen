import type {
    Absence,
    AbsencesReport,
    Unavailability,
    UnavailabilityFormInfo
} from "./AbsenceUtils";
import type {
    EventField,
    EventFormInfo,
    InternationalPeriod
} from "./InternationalUtils";
import { getSemesterFromCode } from "@/utils/notes";
import { NotesList, PlanningEvent } from "./types";
import { mergePlanning } from "@/utils/planning";
import { getCloserMonday } from "@/utils/date";
import { PostType } from "@/utils/types";

export function generateDemoNotes(): NotesList[] {
    let notes = [
        {
            code: "24_CIR1N_A1_S1_ALGO_C_DS1",
            notes: [
                {
                    date: "18/10/2024",
                    code: "24_CIR1N_A1_S1_ALGO_C_DS1",
                    subject: "Algorithmique C DS1 S1",
                    note: "17.83",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_ALGO_C_DS2",
            notes: [
                {
                    date: "29/11/2024",
                    code: "24_CIR1N_A1_S1_ALGO_C_DS2",
                    subject: "Algorithmique C DS2 S1",
                    note: "19.50",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_ANGLAIS_DS",
            notes: [
                {
                    date: "08/10/2024",
                    code: "24_CIR1N_A1_S1_ANGLAIS_DS",
                    subject: "Anglais DS S1",
                    note: "17.40",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_CULTURE_NUM_CC",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIR1N_A1_S1_CULTURE_NUM_CC",
                    subject: "Culture numérique Contrôle continu S1",
                    note: "19.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_LINUX_CC",
            notes: [
                {
                    date: "26/11/2024",
                    code: "24_CIR1N_A1_S1_LINUX_CC",
                    subject: "Linux Contrôle continu S1",
                    note: "18.96",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_MATH_CC",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIR1N_A1_S1_MATH_CC",
                    subject: "Mathématiques Contrôle continu S1",
                    note: "18.80",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_MATH_DS1",
            notes: [
                {
                    date: "24/09/2024",
                    code: "24_CIR1N_A1_S1_MATH_DS1",
                    subject: "Mathématiques DS1 S1",
                    note: "18.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_MATH_DS2",
            notes: [
                {
                    date: "05/11/2024",
                    code: "24_CIR1N_A1_S1_MATH_DS2",
                    subject: "Mathématiques DS2 S1",
                    note: "17.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_MATH_DS3",
            notes: [
                {
                    date: "04/12/2024",
                    code: "24_CIR1N_A1_S1_MATH_DS3",
                    subject: "Mathématiques DS3 S1",
                    note: "19.50",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_CC",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_CC",
                    subject: "Physique Contôle continu S1",
                    note: "20.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_DS1",
            notes: [
                {
                    date: "02/10/2024",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_DS1",
                    subject: "Physique DS1 S1",
                    note: "20.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_DS2",
            notes: [
                {
                    date: "13/11/2024",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_DS2",
                    subject: "Physique DS2 S1",
                    note: "18.50",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_DS3",
            notes: [
                {
                    date: "11/12/2024",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_DS3",
                    subject: "Physique DS3 S1",
                    note: "20.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_DSS",
            notes: [
                {
                    date: "13/01/2025",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_DSS",
                    subject: "Physique DS Synthèse S1",
                    note: "16.25",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_PHYSIQUE_TP",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIR1N_A1_S1_PHYSIQUE_TP",
                    subject: "Physique TP S1",
                    note: "15.25",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_SI_DS",
            notes: [
                {
                    date: "26/11/2024",
                    code: "24_CIR1N_A1_S1_SI_DS",
                    subject: "Sciences de l'Ingénieur DS S1",
                    note: "20.00",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIR1N_A1_S1_WEB_FRONT_DS",
            notes: [
                {
                    date: "17/12/2024",
                    code: "24_CIR1N_A1_S1_WEB_FRONT_DS",
                    subject: "Web Frontend DS S1",
                    note: "18.75",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIPA3N_CARTO_S5",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIPA3N_CARTO_S5",
                    subject: "Test semestre",
                    note: "16.99",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CIPA3N_ENTREPRENEURIAT_S6",
            notes: [
                {
                    date: "10/01/2025",
                    code: "24_CIPA3N_ENTREPRENEURIAT_S6",
                    subject: "Entrepreneuriat S6",
                    note: "15.99",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CSI2N_A2_S3_INFO_DS",
            notes: [
                {
                    date: "10/04/2025",
                    subject: "Algorithmique Python DS S3",
                    code: "24_CSI2N_A2_S3_INFO_DS",
                    note: "15.99",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CSI2N_A2_S3_MATH_DS1",
            notes: [
                {
                    date: "10/04/2025",
                    subject: "Mathématiques DS 1 S3",
                    code: "24_CSI2N_A2_S3_MATH_DS1",
                    note: "15.99",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        },
        {
            code: "24_CSI2N_A2_S3_MATH_DS2",
            notes: [
                {
                    date: "10/04/2025",
                    subject: "Mathématiques DS 2 S4",
                    code: "24_CSI2N_A2_S3_MATH_DS2",
                    note: "15.99",
                    absence: "",
                    description: "",
                    instructor: "M. TEST"
                }
            ]
        }
    ];
    return notes;
}

export function generateDemoPlanning(): PlanningEvent[] {
    let planning = [
        {
            id: "15446554",
            title: "Mathématiques S1",
            subject: "Mathématiques",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T08:00:00+0100",
            end: "2025-01-06T10:00:00+0100",
            className: "COURS"
        },
        {
            id: "15716705",
            title: "Physique S1",
            subject: "Physique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T10:15:00+0100",
            end: "2025-01-06T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15689457",
            title: "Culture numérique S1",
            subject: "Informatique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T13:30:00+0100",
            end: "2025-01-06T15:30:00+0100",
            className: "COURS"
        },
        {
            id: "14676049",
            title: "Sciences de l'ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T15:40:00+0100",
            end: "2025-01-06T17:40:00+0100",
            className: "COURS"
        },
        {
            id: "15836659",
            title: "Langage C Expert",
            subject: "Informatique",
            room: "A2_50 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-07T08:00:00+0100",
            end: "2025-01-07T10:00:00+0100",
            className: "TP"
        },
        {
            id: "15446586",
            title: "Mathématiques S1",
            subject: "Mathématiques",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-07T10:15:00+0100",
            end: "2025-01-07T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15447135",
            title: "Langage C Expert",
            subject: "Informatique",
            room: "A2_38 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-07T13:30:00+0100",
            end: "2025-01-07T15:30:00+0100",
            className: "TP"
        },
        {
            id: "15780828",
            title: "Langage C Expert",
            subject: "Informatique",
            room: "A3_34 ISEN_TD M1-02",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-08T08:00:00+0100",
            end: "2025-01-08T10:00:00+0100",
            className: "TP"
        },
        {
            id: "14997890",
            title: "Physique S1",
            subject: "Physique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-08T10:15:00+0100",
            end: "2025-01-08T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15062563",
            title: "Sciences de l'Ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025 TP Groupe 4",
            start: "2025-01-08T15:45:00+0100",
            end: "2025-01-08T17:45:00+0100",
            className: "TP"
        },
        {
            id: "15448889",
            title: "Anglais S1",
            subject: "Anglais",
            room: "A2_50 ISEN",
            instructors: "M. TEST",
            learners:
                "CENT1/CEST1/CIR1/CSI1 Nantes 2024-2025 FHS Groupe C / CENT1 Nantes 2024-2025 / CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025 / CSI1 Nantes 2024-2025",
            start: "2025-01-09T08:00:00+0100",
            end: "2025-01-09T10:00:00+0100",
            className: "COURS"
        },
        {
            id: "15448937",
            title: "Formation Humaine et Sociale S1",
            subject: "FHS",
            room: "A2_32 ISEN_CO-DESIGN",
            instructors: "M. TEST",
            learners:
                "CENT1/CEST1/CIR1/CSI1 Nantes 2024-2025 FHS Groupe C / CENT1 Nantes 2024-2025 / CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025 / CSI1 Nantes 2024-2025",
            start: "2025-01-09T10:15:00+0100",
            end: "2025-01-09T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15348524",
            title: "Education Physique et Sportive S1",
            subject: "Sport",
            room: "",
            instructors: "M. TEST",
            learners:
                "CENT1 Nantes 2024-2025 Groupe Sport / CENT2 Nantes 2024-2025 Groupe Sport / CEST1 Nantes 2024-2025 Groupe Sport / CEST2 Nantes 2024-2025 Groupe Sport / CIR1 Nantes 2024-2025 Groupe Sport / CIR2 Nantes 2024-2025 Groupe Sport / CSI1 Nantes 2024-2025 Groupe Sport / CSI2 Nantes 2024-2025 Groupe Sport",
            start: "2025-01-09T16:00:00+0100",
            end: "2025-01-09T17:00:00+0100",
            className: "COURS"
        },
        {
            id: "15689502",
            title: "Réunion",
            subject: "Réunion",
            room: "A3_40 ISEN_PROJET/DS",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T08:30:00+0100",
            end: "2025-01-10T08:45:00+0100",
            className: "COURS"
        },
        {
            id: "15689502",
            title: "Réunion 2",
            subject: "Réunion 2",
            room: "A3_40 ISEN_PROJET/DS",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T09:00:00+0100",
            end: "2025-01-10T09:30:00+0100",
            className: "COURS"
        },
        {
            id: "15446630",
            title: "Mathématiques S1",
            subject: "Mathématiques",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T09:45:00+0100",
            end: "2025-01-10T11:45:00+0100",
            className: "COURS"
        },
        {
            id: "15062584",
            title: "Sciences de l'Ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A2_42 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025 TP Groupe 4",
            start: "2025-01-10T15:45:00+0100",
            end: "2025-01-10T17:45:00+0100",
            className: "TP"
        },
        {
            id: "15062584",
            title: "Sciences de l'Ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A2_TEST ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025 TP Groupe 4",
            start: "2025-01-10T15:45:00+0100",
            end: "2025-01-10T17:45:00+0100",
            className: "TP"
        }
    ];
    let newPlanning = [
        {
            id: "15446554",
            title: "Mathématiques S1",
            subject: "Mathématiques N",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T08:00:00+0100",
            end: "2025-01-06T10:00:00+0100",
            className: "COURS"
        },
        {
            id: "15716705",
            title: "Physique S1",
            subject: "Physique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T10:15:00+0100",
            end: "2025-01-06T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15689457",
            title: "Etude de controverse sociotechniques S5",
            subject: "Informatique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T13:30:00+0100",
            end: "2025-01-06T15:30:00+0100",
            className: "COURS"
        },
        {
            id: "14676049",
            title: "Sciences de l'ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-06T15:40:00+0100",
            end: "2025-01-06T17:40:00+0100",
            className: "COURS"
        },
        {
            id: "15836659",
            title: "Langage C Expert",
            subject: "Informatique N",
            room: "A2_50 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-07T08:00:00+0100",
            end: "2025-01-07T10:00:00+0100",
            className: "TP"
        },
        {
            id: "15446586",
            title: "Mathématiques S1",
            subject: "Mathématiques",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-07T10:15:00+0100",
            end: "2025-01-07T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15447135",
            title: "Langage C Expert",
            subject: "Informatique",
            room: "A2_38 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-07T13:30:00+0100",
            end: "2025-01-07T15:30:00+0100",
            className: "TP"
        },
        {
            id: "15780828",
            title: "Langage C Expert",
            subject: "Informatique",
            room: "A3_34 ISEN_TD M1-02",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025",
            start: "2025-01-08T08:00:00+0100",
            end: "2025-01-08T10:00:00+0100",
            className: "TP"
        },
        {
            id: "14997890",
            title: "Physique S1",
            subject: "Physique",
            room: "A2_40 ISEN_ TD C3-01",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-08T10:15:00+0100",
            end: "2025-01-08T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15062563",
            title: "Sciences de l'Ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025 TP Groupe 4",
            start: "2025-01-08T15:45:00+0100",
            end: "2025-01-08T17:45:00+0100",
            className: "TP"
        },
        {
            id: "15448889",
            title: "Anglais S1",
            subject: "Anglais",
            room: "A2_50 ISEN",
            instructors: "M. TEST",
            learners:
                "CENT1/CEST1/CIR1/CSI1 Nantes 2024-2025 FHS Groupe C / CENT1 Nantes 2024-2025 / CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025 / CSI1 Nantes 2024-2025",
            start: "2025-01-09T08:00:00+0100",
            end: "2025-01-09T10:00:00+0100",
            className: "COURS"
        },
        {
            id: "15448937",
            title: "Formation Humaine et Sociale S1",
            subject: "FHS",
            room: "A2_32 ISEN_CO-DESIGN",
            instructors: "M. TEST",
            learners:
                "CENT1/CEST1/CIR1/CSI1 Nantes 2024-2025 FHS Groupe C / CENT1 Nantes 2024-2025 / CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025 / CSI1 Nantes 2024-2025",
            start: "2025-01-09T10:15:00+0100",
            end: "2025-01-09T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15448938",
            title: "Conférence Intelligence Artificielle",
            subject: "Conférence",
            room: "A0_54 ISEN_AMPHI",
            instructors: "M. TEST",
            learners:
                "CENT1/CEST1/CIR1/CSI1 Nantes 2024-2025 FHS Groupe C / CENT1 Nantes 2024-2025 / CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025 / CSI1 Nantes 2024-2025",
            start: "2025-01-09T10:15:00+0100",
            end: "2025-01-09T12:15:00+0100",
            className: "COURS"
        },
        {
            id: "15348524",
            title: "Education Physique et Sportive S1",
            subject: "Sport  N",
            room: "",
            instructors: "M. TEST",
            learners:
                "CENT1 Nantes 2024-2025 Groupe Sport / CENT2 Nantes 2024-2025 Groupe Sport / CEST1 Nantes 2024-2025 Groupe Sport / CEST2 Nantes 2024-2025 Groupe Sport / CIR1 Nantes 2024-2025 Groupe Sport / CIR2 Nantes 2024-2025 Groupe Sport / CSI1 Nantes 2024-2025 Groupe Sport / CSI2 Nantes 2024-2025 Groupe Sport",
            start: "2025-01-09T16:00:00+0100",
            end: "2025-01-09T17:00:00+0100",
            className: "COURS"
        },
        {
            id: "15689502",
            title: "Réunion",
            subject: "Réunion",
            room: "A3_40 ISEN_PROJET/DS",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T08:30:00+0100",
            end: "2025-01-10T08:45:00+0100",
            className: "COURS"
        },
        {
            id: "15689502",
            title: "Réunion 2",
            subject: "Réunion 2",
            room: "A3_40 ISEN_PROJET/DS",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T09:00:00+0100",
            end: "2025-01-10T09:30:00+0100",
            className: "COURS"
        },
        {
            id: "15446630",
            title: "Mathématiques S1",
            subject: "Mathématiques",
            room: "A0_48 ISEN_EVENEMENTIELLE",
            instructors: "M. TEST",
            learners: "CEST1 Nantes 2024-2025 / CIR1 Nantes 2024-2025",
            start: "2025-01-10T09:45:00+0100",
            end: "2025-01-10T11:45:00+0100",
            className: "COURS"
        },
        {
            id: "15062584",
            title: "Sciences de l'Ingénieur S1",
            subject: "Sciences de l'Ingénieur",
            room: "A2_42 ISEN",
            instructors: "M. TEST",
            learners: "CIR1 Nantes 2024-2025 TP Groupe 4",
            start: "2025-01-10T15:45:00+0100",
            end: "2025-01-10T17:45:00+0100",
            className: "TP"
        }
    ];

    // Fonction pour ajuster la date
    const adjustDate = (dateStr: string) => {
        const weekStart = getCloserMonday(new Date());

        const original = new Date(dateStr);
        const adjusted = new Date(weekStart);

        // Jour de la semaine 0‑6 (lundi = 1)
        const dayOfWeek = original.getDay();
        const offset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        adjusted.setDate(weekStart.getDate() + offset);

        adjusted.setHours(original.getHours(), original.getMinutes(), 0, 0);

        return adjusted.toISOString();
    };

    const adjustedPlanning = planning.map((event) => ({
        ...event,
        start: adjustDate(event.start),
        end: adjustDate(event.end)
    }));
    const newAdjustedPlanning = newPlanning.map((event) => ({
        ...event,
        start: adjustDate(event.start),
        end: adjustDate(event.end)
    }));

    return mergePlanning(adjustedPlanning, newAdjustedPlanning);
}

// Descriptions de démonstration (comme sur WebAurion, tous les cours n'en ont pas)
const demoEventDescriptions: Record<string, string> = {
    "15689502":
        "Réunion de rentrée : présentation du semestre et des projets à venir.",
    "15448938":
        "Conférence animée par un ingénieur en intelligence artificielle, la présence est obligatoire."
};

export function getDemoEventDescription(eventId: string): string {
    return demoEventDescriptions[eventId] || "";
}

export function generateDemoPosts(): PostType[] {
    return [
        {
            type: "post",
            date: "10/10/2025",
            title: "Post de démonstration",
            club: {
                name: "Appen",
                image: "https://cdn.studysen.fr/images/cf028e9fc497705417841249d7f5a320"
            },
            description:
                "Bienvenue sur Studysen !\n Ceci est un exemple de contenu pour illustrer l'apparence des posts dans l'application Studysen.",
            link: "https://studysen.fr",
            address: "",
            info: {
                startTime: undefined,
                price: undefined,
                ageLimit: undefined
            },
            imageUri:
                "https://cdn.studysen.fr/images/7d9115b05abbf7dccff4d3a0ca42ac3e"
        }
    ];
}

// ─── Absences et indisponibilités (mode démo) ───────────────────────────────

// Jour relatif à aujourd'hui, au format aaaa-mm-jj et jj/mm/aaaa
function demoDay(daysAgo: number) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    const pad = (n: number) => String(n).padStart(2, "0");
    const iso = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const label = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
    return { iso, label };
}

export function generateDemoAbsences(): AbsencesReport {
    const recent = demoDay(2);
    const older = demoDay(23);
    const oldest = demoDay(60);
    const absences: Absence[] = [
        {
            id: "demo-absence-1",
            date: recent.iso,
            dateLabel: recent.label,
            start: "17:30",
            end: "19:30",
            duration: "2:00",
            reason: "Absence non justifiée",
            kind: "unjustified",
            course: "Japonais",
            instructor: "Marie MARTIN",
            discipline: "Langue vivante 2"
        },
        {
            id: "demo-absence-2",
            date: older.iso,
            dateLabel: older.label,
            start: "08:00",
            end: "10:00",
            duration: "1:00",
            reason: "Retard en cours ou départ",
            kind: "late",
            course: "Linux S5",
            instructor: "Paul DURAND",
            discipline: "Linux"
        },
        {
            id: "demo-absence-3",
            date: oldest.iso,
            dateLabel: oldest.label,
            start: "14:00",
            end: "18:30",
            duration: "4:30",
            reason: "Absences diverses justifiées",
            kind: "justified",
            course: "",
            instructor: "",
            discipline: "Événement extérieur"
        }
    ];
    return { absences, total: absences.length, totalDuration: "7:30" };
}

export function generateDemoUnavailabilities(): Unavailability[] {
    const recent = demoDay(3).label;
    const older = demoDay(60).label;
    return [
        {
            start: `${recent} 08:00`,
            end: `${recent} 12:00`,
            reason: "En cours de validation",
            comment: "Rendez-vous médical",
            proof: "certificat.pdf"
        },
        {
            start: `${older} 08:00`,
            end: `${older} 19:00`,
            reason: "Autre",
            comment: "Forum entreprises",
            proof: null
        }
    ];
}

// Mêmes champs obligatoires que le formulaire ISEN Ouest
export const DEMO_UNAVAILABILITY_FORM: UnavailabilityFormInfo = {
    defaultReason: "demo-validation",
    reasonOptions: [
        { value: "demo-validation", label: "En cours de validation" }
    ],
    required: {
        start: true,
        end: true,
        reason: true,
        comment: true,
        proof: false
    },
    description: "",
    proofDescription: "",
    evaluationLabel: "Une évaluation est planifiée pendant mon indisponibilité"
};

// Mes expériences internationales (mode démo)
export function generateDemoInternationalPeriods(): InternationalPeriod[] {
    return [
        {
            id: "demo-intl-1",
            frame: "Stage M1",
            country: "Irlande",
            weeks: "12",
            period: "02/06/2026 - 29/08/2026",
            accepted: "yes",
            validated: "yes",
            documents: "Convention de stage"
        },
        {
            id: "demo-intl-2",
            frame: "S8 Académique",
            country: "Japon",
            weeks: "18",
            period: "26/01/2027 - 31/05/2027",
            accepted: "unknown",
            validated: "unknown",
            documents: ""
        }
    ];
}

const demoField = (
    name: string,
    label: string,
    kind: EventField["kind"],
    extra: Partial<EventField> = {}
): EventField => ({
    name,
    focusName: null,
    label,
    kind,
    role: null,
    required: true,
    options: [],
    section: "",
    ...extra
});

export const DEMO_INTERNATIONAL_FORM: EventFormInfo = {
    proofLabel: "Justificatif (convention, contrat, attestation des hôtes...)",
    acceptsProof: true,
    fields: [
        demoField("campus", "Mon campus", "select", {
            options: [
                { value: "brest", label: "BREST" },
                { value: "nantes", label: "NANTES" },
                { value: "rennes", label: "RENNES" }
            ]
        }),
        demoField("start", "Début", "date", {
            role: "start",
            section: "Dates"
        }),
        demoField("end", "Fin", "date", { role: "end", section: "Dates" }),
        demoField("weeks", "Durée (en semaines)", "text", {
            role: "weeks",
            section: "Dates"
        }),
        demoField("details", "Détails sur l'expérience", "textarea", {
            section: "Description"
        }),
        demoField("frame", "Dans quel cadre ?", "select", {
            section: "Description",
            options: [
                { value: "m1", label: "Stage M1" },
                { value: "s8", label: "S8 Académique" }
            ]
        }),
        demoField("country", "Pays", "select", {
            section: "Description",
            options: [
                { value: "ie", label: "Irlande" },
                { value: "jp", label: "Japon" }
            ]
        })
    ]
};
