import { calculateRecordingOutcome, type RecordingOutcomeInput, type RecordingOutcomeResult, type RecordingPerformerInput } from './recordingOutcomeCalculator.ts';

// Generated from the stage instrument catalogue, roster aliases and actual
// skillTree slugs. Unknown/unsupported tracks fail closed, never guess a skill.
const tracks: Record<string,{kind:string;tiers:string[]}> = {
  "12_string_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_12_string_guitar",
      "instruments_professional_12_string_guitar",
      "instruments_mastery_12_string_guitar"
    ]
  },
  "accordion": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_accordion",
      "instruments_professional_accordion",
      "instruments_mastery_accordion"
    ]
  },
  "acoustic_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_acoustic_guitar",
      "instruments_professional_acoustic_guitar",
      "instruments_mastery_acoustic_guitar"
    ]
  },
  "african_drumming": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_african_drums",
      "instruments_professional_african_drums",
      "instruments_mastery_african_drums"
    ]
  },
  "african_drums": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_african_drums",
      "instruments_professional_african_drums",
      "instruments_mastery_african_drums"
    ]
  },
  "alto_sax": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_alto_sax",
      "instruments_professional_alto_sax",
      "instruments_mastery_alto_sax"
    ]
  },
  "alto_saxophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_alto_sax",
      "instruments_professional_alto_sax",
      "instruments_mastery_alto_sax"
    ]
  },
  "analog_synth": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_analog_synth",
      "instruments_professional_analog_synth",
      "instruments_mastery_analog_synth"
    ]
  },
  "analog_synthesizer": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_analog_synth",
      "instruments_professional_analog_synth",
      "instruments_mastery_analog_synth"
    ]
  },
  "backing_vocals": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "bagpipes": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bagpipes",
      "instruments_professional_bagpipes",
      "instruments_mastery_bagpipes"
    ]
  },
  "balalaika": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_balalaika",
      "instruments_professional_balalaika",
      "instruments_mastery_balalaika"
    ]
  },
  "banjo": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_banjo",
      "instruments_professional_banjo",
      "instruments_mastery_banjo"
    ]
  },
  "bari_sax": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bari_sax",
      "instruments_professional_bari_sax",
      "instruments_mastery_bari_sax"
    ]
  },
  "baritone_saxophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bari_sax",
      "instruments_professional_bari_sax",
      "instruments_mastery_bari_sax"
    ]
  },
  "basic_singing": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "bass": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bass_guitar",
      "instruments_professional_bass_guitar",
      "instruments_mastery_bass_guitar"
    ]
  },
  "bass_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bass_guitar",
      "instruments_professional_bass_guitar",
      "instruments_mastery_bass_guitar"
    ]
  },
  "bassist": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bass_guitar",
      "instruments_professional_bass_guitar",
      "instruments_mastery_bass_guitar"
    ]
  },
  "bassoon": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bassoon",
      "instruments_professional_bassoon",
      "instruments_mastery_bassoon"
    ]
  },
  "biwa": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_biwa",
      "instruments_professional_biwa",
      "instruments_mastery_biwa"
    ]
  },
  "bouzouki": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_bouzouki",
      "instruments_professional_bouzouki",
      "instruments_mastery_bouzouki"
    ]
  },
  "cajon": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_cajon",
      "instruments_professional_cajon",
      "instruments_mastery_cajon"
    ]
  },
  "celesta": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_celesta",
      "instruments_professional_celesta",
      "instruments_mastery_celesta"
    ]
  },
  "cello": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_cello",
      "instruments_professional_cello",
      "instruments_mastery_cello"
    ]
  },
  "charango": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_charango",
      "instruments_professional_charango",
      "instruments_mastery_charango"
    ]
  },
  "clarinet": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_clarinet",
      "instruments_professional_clarinet",
      "instruments_mastery_clarinet"
    ]
  },
  "classical_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_guitar",
      "instruments_professional_classical_guitar",
      "instruments_mastery_classical_guitar"
    ]
  },
  "classical_piano": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "clavinet": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_clavinet",
      "instruments_professional_clavinet",
      "instruments_mastery_clavinet"
    ]
  },
  "concertina": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_concertina",
      "instruments_professional_concertina",
      "instruments_mastery_concertina"
    ]
  },
  "cornet": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_cornet",
      "instruments_professional_cornet",
      "instruments_mastery_cornet"
    ]
  },
  "didgeridoo": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_didgeridoo",
      "instruments_professional_didgeridoo",
      "instruments_mastery_didgeridoo"
    ]
  },
  "digital_synth": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_digital_synth",
      "instruments_professional_digital_synth",
      "instruments_mastery_digital_synth"
    ]
  },
  "digital_synthesizer": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_digital_synth",
      "instruments_professional_digital_synth",
      "instruments_mastery_digital_synth"
    ]
  },
  "dj": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_turntablism",
      "instruments_professional_turntablism",
      "instruments_mastery_turntablism"
    ]
  },
  "dj_scratching": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_turntablism",
      "instruments_professional_turntablism",
      "instruments_mastery_turntablism"
    ]
  },
  "dobro": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_dobro",
      "instruments_professional_dobro",
      "instruments_mastery_dobro"
    ]
  },
  "dobro_resonator": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_dobro",
      "instruments_professional_dobro",
      "instruments_mastery_dobro"
    ]
  },
  "double_bass": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_upright_bass",
      "instruments_professional_upright_bass",
      "instruments_mastery_upright_bass"
    ]
  },
  "drum_kit": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rock_drums",
      "instruments_professional_rock_drums",
      "instruments_mastery_rock_drums"
    ]
  },
  "drummer": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rock_drums",
      "instruments_professional_rock_drums",
      "instruments_mastery_rock_drums"
    ]
  },
  "drums": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rock_drums",
      "instruments_professional_rock_drums",
      "instruments_mastery_rock_drums"
    ]
  },
  "electric_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electric_guitar",
      "instruments_professional_electric_guitar",
      "instruments_mastery_electric_guitar"
    ]
  },
  "electronic_drums": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electronic_drums",
      "instruments_professional_electronic_drums",
      "instruments_mastery_electronic_drums"
    ]
  },
  "erhu": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_erhu",
      "instruments_professional_erhu",
      "instruments_mastery_erhu"
    ]
  },
  "euphonium": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_euphonium",
      "instruments_professional_euphonium",
      "instruments_mastery_euphonium"
    ]
  },
  "eurorack": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_eurorack",
      "instruments_professional_eurorack",
      "instruments_mastery_eurorack"
    ]
  },
  "eurorack_modular": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_eurorack",
      "instruments_professional_eurorack",
      "instruments_mastery_eurorack"
    ]
  },
  "ewi": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_ewi",
      "instruments_professional_ewi",
      "instruments_mastery_ewi"
    ]
  },
  "flugelhorn": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_flugelhorn",
      "instruments_professional_flugelhorn",
      "instruments_mastery_flugelhorn"
    ]
  },
  "flute": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_flute",
      "instruments_professional_flute",
      "instruments_mastery_flute"
    ]
  },
  "frame_drum": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_frame_drum",
      "instruments_professional_frame_drum",
      "instruments_mastery_frame_drum"
    ]
  },
  "french_horn": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_french_horn",
      "instruments_professional_french_horn",
      "instruments_mastery_french_horn"
    ]
  },
  "gamelan": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_gamelan",
      "instruments_professional_gamelan",
      "instruments_mastery_gamelan"
    ]
  },
  "glockenspiel": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_glockenspiel",
      "instruments_professional_glockenspiel",
      "instruments_mastery_glockenspiel"
    ]
  },
  "guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electric_guitar",
      "instruments_professional_electric_guitar",
      "instruments_mastery_electric_guitar"
    ]
  },
  "guitarist": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electric_guitar",
      "instruments_professional_electric_guitar",
      "instruments_mastery_electric_guitar"
    ]
  },
  "guzheng": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_guzheng",
      "instruments_professional_guzheng",
      "instruments_mastery_guzheng"
    ]
  },
  "hammond_organ": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_hammond_organ",
      "instruments_professional_hammond_organ",
      "instruments_mastery_hammond_organ"
    ]
  },
  "harmonica": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_harmonica",
      "instruments_professional_harmonica",
      "instruments_mastery_harmonica"
    ]
  },
  "harp": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_harp",
      "instruments_professional_harp",
      "instruments_mastery_harp"
    ]
  },
  "harpsichord": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_harpsichord",
      "instruments_professional_harpsichord",
      "instruments_mastery_harpsichord"
    ]
  },
  "jazz_drums": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_jazz_drums",
      "instruments_professional_jazz_drums",
      "instruments_mastery_jazz_drums"
    ]
  },
  "jazz_piano": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_jazz_piano",
      "instruments_professional_jazz_piano",
      "instruments_mastery_jazz_piano"
    ]
  },
  "kalimba": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_kalimba",
      "instruments_professional_kalimba",
      "instruments_mastery_kalimba"
    ]
  },
  "kalimba_mbira": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_kalimba",
      "instruments_professional_kalimba",
      "instruments_mastery_kalimba"
    ]
  },
  "keyboard": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "keyboards": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "keys": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "keytar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_keytar",
      "instruments_professional_keytar",
      "instruments_mastery_keytar"
    ]
  },
  "kora": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_kora",
      "instruments_professional_kora",
      "instruments_mastery_kora"
    ]
  },
  "lap_steel": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_lap_steel",
      "instruments_professional_lap_steel",
      "instruments_mastery_lap_steel"
    ]
  },
  "lap_steel_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_lap_steel",
      "instruments_professional_lap_steel",
      "instruments_mastery_lap_steel"
    ]
  },
  "latin_percussion": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_latin_percussion",
      "instruments_professional_latin_percussion",
      "instruments_mastery_latin_percussion"
    ]
  },
  "lead_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electric_guitar",
      "instruments_professional_electric_guitar",
      "instruments_mastery_electric_guitar"
    ]
  },
  "lead_vocals": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "loop_station": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_loop_station",
      "instruments_professional_loop_station",
      "instruments_mastery_loop_station"
    ]
  },
  "mandolin": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_mandolin",
      "instruments_professional_mandolin",
      "instruments_mastery_mandolin"
    ]
  },
  "marimba": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_marimba",
      "instruments_professional_marimba",
      "instruments_mastery_marimba"
    ]
  },
  "mellotron": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_mellotron",
      "instruments_professional_mellotron",
      "instruments_mastery_mellotron"
    ]
  },
  "mpc": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_mpc",
      "instruments_professional_mpc",
      "instruments_mastery_mpc"
    ]
  },
  "mpc_maschine": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_mpc",
      "instruments_professional_mpc",
      "instruments_mastery_mpc"
    ]
  },
  "oboe": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_oboe",
      "instruments_professional_oboe",
      "instruments_mastery_oboe"
    ]
  },
  "oud": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_oud",
      "instruments_professional_oud",
      "instruments_mastery_oud"
    ]
  },
  "pan_flute": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_pan_flute",
      "instruments_professional_pan_flute",
      "instruments_mastery_pan_flute"
    ]
  },
  "pedal_steel": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_pedal_steel",
      "instruments_professional_pedal_steel",
      "instruments_mastery_pedal_steel"
    ]
  },
  "pedal_steel_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_pedal_steel",
      "instruments_professional_pedal_steel",
      "instruments_mastery_pedal_steel"
    ]
  },
  "percussion": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_latin_percussion",
      "instruments_professional_latin_percussion",
      "instruments_mastery_latin_percussion"
    ]
  },
  "pianist": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "piano": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_classical_piano",
      "instruments_professional_classical_piano",
      "instruments_mastery_classical_piano"
    ]
  },
  "piccolo": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_piccolo",
      "instruments_professional_piccolo",
      "instruments_mastery_piccolo"
    ]
  },
  "pipe_organ": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_pipe_organ",
      "instruments_professional_pipe_organ",
      "instruments_mastery_pipe_organ"
    ]
  },
  "push_launchpad": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_push_launchpad",
      "instruments_professional_push_launchpad",
      "instruments_mastery_push_launchpad"
    ]
  },
  "recorder": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_recorder",
      "instruments_professional_recorder",
      "instruments_mastery_recorder"
    ]
  },
  "rhodes": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rhodes",
      "instruments_professional_rhodes",
      "instruments_mastery_rhodes"
    ]
  },
  "rhodes_piano": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rhodes",
      "instruments_professional_rhodes",
      "instruments_mastery_rhodes"
    ]
  },
  "rhythm_guitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_electric_guitar",
      "instruments_professional_electric_guitar",
      "instruments_mastery_electric_guitar"
    ]
  },
  "rock_drums": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_rock_drums",
      "instruments_professional_rock_drums",
      "instruments_mastery_rock_drums"
    ]
  },
  "saxophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_alto_sax",
      "instruments_professional_alto_sax",
      "instruments_mastery_alto_sax"
    ]
  },
  "shamisen": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_shamisen",
      "instruments_professional_shamisen",
      "instruments_mastery_shamisen"
    ]
  },
  "singer": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "singing": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "sitar": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_sitar",
      "instruments_professional_sitar",
      "instruments_mastery_sitar"
    ]
  },
  "snare": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_snare",
      "instruments_professional_snare",
      "instruments_mastery_snare"
    ]
  },
  "snare_drum": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_snare",
      "instruments_professional_snare",
      "instruments_mastery_snare"
    ]
  },
  "soprano_sax": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_soprano_sax",
      "instruments_professional_soprano_sax",
      "instruments_mastery_soprano_sax"
    ]
  },
  "soprano_saxophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_soprano_sax",
      "instruments_professional_soprano_sax",
      "instruments_mastery_soprano_sax"
    ]
  },
  "sousaphone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_sousaphone",
      "instruments_professional_sousaphone",
      "instruments_mastery_sousaphone"
    ]
  },
  "steelpan": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_steelpan",
      "instruments_professional_steelpan",
      "instruments_mastery_steelpan"
    ]
  },
  "synth": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_analog_synth",
      "instruments_professional_analog_synth",
      "instruments_mastery_analog_synth"
    ]
  },
  "synthesizer": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_analog_synth",
      "instruments_professional_analog_synth",
      "instruments_mastery_analog_synth"
    ]
  },
  "tabla": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_tabla",
      "instruments_professional_tabla",
      "instruments_mastery_tabla"
    ]
  },
  "taiko": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_taiko",
      "instruments_professional_taiko",
      "instruments_mastery_taiko"
    ]
  },
  "tenor_sax": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_tenor_sax",
      "instruments_professional_tenor_sax",
      "instruments_mastery_tenor_sax"
    ]
  },
  "tenor_saxophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_tenor_sax",
      "instruments_professional_tenor_sax",
      "instruments_mastery_tenor_sax"
    ]
  },
  "theremin": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_theremin",
      "instruments_professional_theremin",
      "instruments_mastery_theremin"
    ]
  },
  "timpani": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_timpani",
      "instruments_professional_timpani",
      "instruments_mastery_timpani"
    ]
  },
  "tin_whistle": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_tin_whistle",
      "instruments_professional_tin_whistle",
      "instruments_mastery_tin_whistle"
    ]
  },
  "trombone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_trombone",
      "instruments_professional_trombone",
      "instruments_mastery_trombone"
    ]
  },
  "trumpet": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_trumpet",
      "instruments_professional_trumpet",
      "instruments_mastery_trumpet"
    ]
  },
  "tuba": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_tuba",
      "instruments_professional_tuba",
      "instruments_mastery_tuba"
    ]
  },
  "turntablism": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_turntablism",
      "instruments_professional_turntablism",
      "instruments_mastery_turntablism"
    ]
  },
  "uilleann": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_uilleann",
      "instruments_professional_uilleann",
      "instruments_mastery_uilleann"
    ]
  },
  "uilleann_pipes": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_uilleann",
      "instruments_professional_uilleann",
      "instruments_mastery_uilleann"
    ]
  },
  "ukulele": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_ukulele",
      "instruments_professional_ukulele",
      "instruments_mastery_ukulele"
    ]
  },
  "upright_bass": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_upright_bass",
      "instruments_professional_upright_bass",
      "instruments_mastery_upright_bass"
    ]
  },
  "vibraphone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_vibraphone",
      "instruments_professional_vibraphone",
      "instruments_mastery_vibraphone"
    ]
  },
  "viola": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_viola",
      "instruments_professional_viola",
      "instruments_mastery_viola"
    ]
  },
  "violin": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_violin",
      "instruments_professional_violin",
      "instruments_mastery_violin"
    ]
  },
  "vocal": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "vocal_performance": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "vocal_performance_skills": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "vocals": {
    "kind": "vocal",
    "tiers": [
      "instruments_basic_vocal_performance",
      "instruments_professional_vocal_performance",
      "instruments_mastery_vocal_performance"
    ]
  },
  "vocoder": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_vocoder",
      "instruments_professional_vocoder",
      "instruments_mastery_vocoder"
    ]
  },
  "wurlitzer": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_wurlitzer",
      "instruments_professional_wurlitzer",
      "instruments_mastery_wurlitzer"
    ]
  },
  "xylophone": {
    "kind": "instrument",
    "tiers": [
      "instruments_basic_xylophone",
      "instruments_professional_xylophone",
      "instruments_mastery_xylophone"
    ]
  }
};
export const ARRANGED_RECORDING_BALANCE_VERSION='recording_stagecraft_parts_v1';
type Part={id:string;performerId:string;role:string;kind:'instrument'|'vocal'};
type Observation=Omit<RecordingPerformerInput,'role'|'arrangementPartId'|'arrangementPrimarySkill'|'accepted'|'attended'>&{accepted:boolean;attended:boolean};
const normalize=(s:string)=>s.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
const level=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(20,n)):0;

export function resolveRecordingTrack(role:string,kind:Part['kind'],skills:Observation['skills']){
  const key=normalize(role);
  if(!Object.prototype.hasOwnProperty.call(tracks,key)||tracks[key].kind!==kind)throw Error('unsupported_recording_track:'+role);
  const tiers=tracks[key].tiers;
  const basic=level(skills[tiers[0]]);
  const professional=basic===20?level(skills[tiers[1]]):0;
  const mastery=basic===20&&professional===20?level(skills[tiers[2]]):0;
  return {skill:basic<20?tiers[0]:professional<20?tiers[1]:tiers[2],score:(basic+professional+mastery)/60*100};
}

/** Server-only adapter for future immutable booking snapshots.
 * Observations must be derived from verified attendance/consent, not browser
 * data. This function neither establishes attendance nor writes rewards.
 * Current production worker deliberately does not call it yet. */
export function calculateArrangedRecordingOutcome(
  input:Omit<RecordingOutcomeInput,'performers'|'requiredRoles'|'requiredArrangementParts'|'balanceVersion'>,
  parts:readonly Part[], observations:readonly Observation[],
):RecordingOutcomeResult {
  if(input.existingOutcome)return input.existingOutcome;
  if(!parts.length||parts.length>100||new Set(parts.map(p=>p.id)).size!==parts.length||
     new Set(parts.map(p=>JSON.stringify([p.performerId,p.kind,normalize(p.role)]))).size!==parts.length)
    throw Error('invalid_arrangement_parts');
  if(new Set(observations.map(p=>p.profileId)).size!==observations.length)throw Error('duplicate_observation');
  const observed=new Map(observations.map(p=>[p.profileId,p]));
  const performers:RecordingPerformerInput[]=[];
  const counts=new Map<string,number>();
  for(const part of parts){
    if(!part.id.trim()||!part.performerId.trim())throw Error('invalid_part_identity');
    const o=observed.get(part.performerId);
    const track=resolveRecordingTrack(part.role,part.kind,o?.skills??{});
    if(!o||o.accepted!==true||o.attended!==true)continue;
    performers.push({...o,role:part.role,arrangementPartId:part.id,arrangementPrimarySkill:track.skill,skills:{...o.skills,[track.skill]:track.score}});
    counts.set(o.profileId,(counts.get(o.profileId)??0)+1);
  }
  const result=calculateRecordingOutcome({...input,requiredRoles:[],requiredArrangementParts:parts,performers,balanceVersion:ARRANGED_RECORDING_BALANCE_VERSION});
  // A session is one time budget. Split performer XP across performed parts,
  // preserving staff awards and aggregating same-profile/same-track grants.
  const grouped=new Map<string,RecordingOutcomeResult['xpAwards'][number]>();
  result.xpAwards.forEach((award,index)=>{
    const amount=index<performers.length?Math.floor(award.amount/(counts.get(award.profileId)??1)):award.amount;
    if(amount<=0)return;
    const key=JSON.stringify([award.profileId,award.skill]);
    const prior=grouped.get(key);
    grouped.set(key,{...award,amount:amount+(prior?.amount??0)});
  });
  return {...result,xpAwards:[...grouped.values()]};
}
