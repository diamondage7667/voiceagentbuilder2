/* tslint:disable */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Session,
  Type,
} from '@google/genai';
import {LitElement, PropertyValueMap, css, html} from 'lit';
import { saveAgent, getAllAgents, getAgentWithSessions } from './supabase';
import {customElement, query, state} from 'lit/decorators.js';
import {createBlob, decode, decodeAudioData} from './utils';
import './visual-3d';

const INDUSTRIES = {
  Construction: [
    'General Contracting',
    'Roofing',
    'Plumbing',
    'HVAC (Heating, Ventilation, and Air Conditioning)',
    'Electrical',
    'Painting (Interior & Exterior)',
    'Landscaping & Hardscaping',
    'Masonry & Concrete',
    'Drywall & Insulation',
    'Flooring & Tiling',
    'Windows & Doors',
    'Demolition & Excavation',
    'Carpentry (Rough & Finish)',
    'Siding & Gutters',
    'Foundation & Framing',
    'Cabinetry & Millwork',
    'Fencing & Decking',
  ],
  Health: [
    'General & Family Medicine Clinic',
    'Dental Clinic',
    'Chiropractic Clinic',
    'Physiotherapy & Rehabilitation',
    'Optometry Clinic',
    'Dermatology & Skincare',
    'Mental Health & Counseling',
    'Pediatrics Clinic',
    'Orthopedic Specialist',
    'Cardiology Clinic',
    'Podiatry Clinic',
    'Massage Therapy Center',
    'Acupuncture & Holistic Health',
    'Urgent Care Center',
    'Medical Spa & Aesthetics',
    'Veterinary Clinic',
    'Pharmacy',
  ],
  Auto: [
    'General Mechanical Repair',
    'Auto Body & Collision Center',
    'Oil Change & Tune-Up Service',
    'Tire Sales & Service',
    'Brake Repair Specialist',
    'Transmission Service',
    'Car Wash & Detailing',
    'Auto Glass Repair',
    'Car Audio & Security',
    'Towing & Roadside Assistance',
    'Used Car Dealership',
    'New Car Dealership',
    'Auto Parts Supplier',
    'Smog & Emissions Testing',
    'Performance & Customization Shop',
    'RV & Motorhome Repair',
  ],
  'Real Estate': [
    'Residential Sales',
    'Commercial Sales',
    'Property Management (Residential & Commercial)',
    'Apartment & Home Rentals',
    'Real Estate Appraisal',
    'Home Inspection',
    'Mortgage Brokering',
    'Real Estate Law Firm',
    'Title & Escrow Company',
    'Vacation Rental Management',
    'Real Estate Investing',
    'Land & Lot Sales',
    'New Construction Sales',
    'Luxury Property Specialist',
    'Industrial & Warehouse Leasing',
    'Real Estate Marketing',
  ],
  Hospitality: [
    'Hotel & Resort',
    'Restaurant (Full Service)',
    'Cafe & Coffee Shop',
    'Bar & Pub',
    'Catering Company',
    'Event & Wedding Venue',
    'Event Planning Services',
    'Bed & Breakfast',
    'Nightclub & Lounge',
    'Food Truck Operator',
    'Bakery & Sweet Shop',
    'Tour Guide Services',
    'Travel Agency',
    'Pizzeria',
    'Brewery / Winery',
    'Juice & Smoothie Bar',
  ],
  Other: [],
};

const INDUSTRY_DATA_POINTS = {
  Construction: ['Property Address', 'Type of Service Needed'],
  Health: ['Reason for Visit', 'Date of Birth'],
  Auto: ['Vehicle Make/Model', 'Service Required'],
  'Real Estate': ['Property of Interest', 'Budget'],
  Hospitality: ['Reservation Date', 'Number of Guests'],
  Other: [],
};

const INDUSTRY_EMOJIS: {[key: string]: string} = {
  Construction: '🏗️',
  Health: '⚕️',
  Auto: '🚗',
  'Real Estate': '🏠',
  Hospitality: '🏨',
  Other: '🏢',
};

const SLIDES = [
  {text: 'Never miss a call again. AI Answers 24/7.', emoji: '📞⏰'},
  {text: 'Captures leads before they go to voicemail.', emoji: '🎣📥'},
  {text: 'Automates bookings, FAQs, quotes & more.', emoji: '🗓️'},
  {text: 'Handles multiple calls at once.', emoji: '📞📞📞'},
  {
    text: 'Centralized dashboard to manage leads.',
    emoji: '📊',
  },
  {text: 'Can process payments over the phone.', emoji: '💳💸'},
  {text: 'Realtime information retrieval from database.', emoji: '🗄️'},
  {text: 'Ability to transfer to human assistant.', emoji: '🤝🧑‍💼'},
  {text: 'Records all call audio and transcripts.', emoji: '⏺️📝'},
  {text: 'Automatic language adjustment based on caller.', emoji: '🌎🗣️'},
];

const AGENT_TYPES = [
  'Answer Instantly and Handle Everything',
  'Answer Instantly And Transfer to Human',
  'Answer Missed Calls Replacing Voicemail',
];

const DEFAULT_FORM_DATA = {
  companyName: '',
  industry: 'Construction',
  subIndustry: 'General Contracting',
  dataPoints: ['Name', 'Phone Number', 'Email', 'Availability', 'Budget'],
  customDataPoint: '',
  customInstructions: '',
  voice: 'Puck',
  greetingMessage: '',
  agentType: AGENT_TYPES[0],
};

interface CallSession {
  id: string;
  timestamp: number;
  transcript: {speaker: 'user' | 'agent'; text: string}[];
  structuredData: Record<string, string>;
}

interface Agent extends Omit<typeof DEFAULT_FORM_DATA, 'customDataPoint'> {
  id: string;
  selectedGender: 'Male' | 'Female';
  summary?: string;
  sessions?: CallSession[];
}
@customElement('gdm-live-audio')
export class GdmLiveAudio extends LitElement {
  @state() isRecording = false;
  @state() status = 'Ready to test. Click Start to begin.';
  @state() error = '';
  @state() currentStep = 1;
  @state() testPrompt = '';
  @state() private currentSlide = 0;
  @state() private isVideoModalOpen = false;
  @state() private playingVoice: string | null = null;
  @state() private loadingVoice: string | null = null;
  @state() private view: 'builder' | 'library' | 'calling' | 'dashboard' =
    'builder';
  @state() private agentLibrary: Agent[] = [];
  @state() private editingAgentId: string | null = null;
  @state() private callingAgent: Agent | null = null;
  @state() private dashboardAgent: Agent | null = null;
  @state() private selectedSession: CallSession | null = null;
  @state() private isSavingAgent = false;
  private callAfterUpdate = false;
  private previewAudioSource: AudioBufferSourceNode | null = null;

  @query('.video-modal-content video')
  private videoElement: HTMLVideoElement;

  @state() private formData = {...DEFAULT_FORM_DATA};
  @state() private selectedGender: 'Male' | 'Female' = 'Male';
  @state() private isGeneratingDataPoints = false;
  @state() private isGeneratingPrompts = false;
  @state() private generatedDataPoints: string[] = [];
  @state() private isWaitingForAgent = false;

  @query('#ringing-sound') private ringingSound: HTMLAudioElement;

  private client: GoogleGenAI;
  private session: Session;
  private sessionPromise: Promise<Session>;
  private slideInterval: number;

  private inputAudioContext = new (window.AudioContext ||
    (window as any).webkitAudioContext)({sampleRate: 16000});
  private outputAudioContext = new (window.AudioContext ||
    (window as any).webkitAudioContext)({sampleRate: 24000});
  @state() inputNode = this.inputAudioContext.createGain();
  @state() outputNode = this.outputAudioContext.createGain();
  private nextStartTime = 0;
  private mediaStream: MediaStream;
  private scriptProcessorNode: ScriptProcessorNode;
  private sources = new Set<AudioBufferSourceNode>();

  private currentTranscript: {speaker: 'user' | 'agent'; text: string}[] = [];
  private currentInputTranscription = '';
  private currentOutputTranscription = '';

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: 'Google Sans', sans-serif;
      background-color: #fff;
      width: 100%;
      height: 100%;
      color: #333;
      box-sizing: border-box;
    }

    .form-container,
    .library-container,
    .dashboard-container {
      padding: 2rem clamp(1.5rem, 4vw, 3rem);
      width: 100%;
      max-width: 800px;
      min-height: 600px;
      display: flex;
      flex-direction: column;
      transition: all 0.3s ease;
    }
    .form-container,
    .library-container {
      max-width: 700px;
    }

    .library-header {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-bottom: 1.5rem;
    }

    .agent-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 1.5rem;
      overflow-y: auto;
      flex-grow: 1;
    }

    .agent-card {
      border: 1px solid #dadce0;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      transition: background-color 0.2s ease;
      justify-content: space-between;
      aspect-ratio: 1;
    }

    .agent-card:hover {
      background-color: #f8f9fa;
    }

    .create-new-card {
      border: 2px dashed #dadce0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      cursor: pointer;
      transition: all 0.2s ease;
      color: #5f6368;
      aspect-ratio: 1;
      background-color: transparent;
      padding: 1rem;
      font-size: 1rem;
      font-weight: 500;
      font-family: 'Google Sans', sans-serif;
    }

    .create-new-card:hover {
      border-color: #1a73e8;
      background-color: #e8f0fe;
      color: #1a73e8;
    }

    .create-new-card svg {
      width: 48px;
      height: 48px;
    }

    .card-header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .card-emoji {
      font-size: 1.5rem;
      background-color: #e8f0fe;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .card-title {
      font-size: 1.1rem;
      font-weight: 500;
      color: #202124;
      word-break: break-word;
    }

    .card-details {
      font-size: 0.8rem;
      color: #5f6368;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      flex-grow: 1;
    }
    .card-details span {
      line-height: 1.3;
    }

    .card-summary {
      font-style: italic;
      color: #202124;
    }

    .card-actions {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .card-footer {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .card-btn {
      flex-grow: 1;
      padding: 0.5rem;
      font-size: 0.8rem;
    }

    .card-btn-call {
      background-color: #34a853;
      color: white;
    }
    .card-btn-call:hover {
      background-color: #1e8e3e;
    }

    .card-btn-edit {
      background-color: #e8f0fe;
      color: #1a73e8;
    }
    .card-btn-edit:hover {
      background-color: #d2e3fc;
    }
    .card-btn-delete {
      background-color: #fce8e6;
      color: #d93025;
    }
    .card-btn-delete:hover {
      background-color: #f9ddda;
    }

    .card-btn-dashboard {
      width: 100%;
      padding: 0.5rem;
      font-size: 0.8rem;
      background-color: transparent;
      color: #1a73e8;
      font-weight: 500;
      border: 1px solid #1a73e8;
    }
    .card-btn-dashboard:hover {
      background-color: #e8f0fe;
    }

    .card-btn-assign {
      width: 100%;
      padding: 0.5rem;
      font-size: 0.8rem;
      background-color: #f1f3f4;
      color: #202124;
      font-weight: 500;
    }
    .card-btn-assign:hover {
      background-color: #e8eaed;
    }

    .empty-library-message {
      text-align: center;
      margin-top: 2rem;
      color: #5f6368;
    }
    .empty-library-message h3 {
      font-weight: 500;
      color: #202124;
    }

    .progress-bar {
      display: flex;
      justify-content: space-between;
      margin-bottom: 2rem;
      position: relative;
    }

    .progress-line-track {
      position: absolute;
      top: 15px; /* Center of the circle */
      left: 0;
      width: 100%;
      height: 4px;
      background-color: #e0e0e0;
      z-index: 1;
    }

    .progress-line-fill {
      height: 100%;
      background-color: #34a853; /* Green */
      transition: width 0.4s ease-in-out;
    }

    .progress-step {
      display: flex;
      flex-direction: column;
      align-items: center;
      z-index: 2;
      background-color: white;
      padding: 0 10px;
      font-size: 0.8rem;
      color: #999;
      text-align: center;
    }

    .step-circle {
      width: 30px;
      height: 30px;
      background-color: #e0e0e0;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 0.5rem;
      font-weight: bold;
      transition: all 0.3s ease;
      border-radius: 50%;
    }

    .progress-step.active .step-circle {
      background-color: #4285f4;
      color: white;
    }

    .progress-step.active {
      color: #4285f4;
      font-weight: bold;
    }

    .form-step {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
    }

    .logo-container {
      display: flex;
      justify-content: center;
      margin-bottom: 20px;
    }

    .header-logo {
      max-width: 140px;  /* Reduced from 200px by 30% */
      height: auto;
    }

    .form-container h2 {
      color: #202124;
      margin: 0 0 24px 0;
      text-align: center;
      font-size: 1.8rem;
    }

    h3 {
      color: #202124;
      font-weight: 500;
      margin-top: 0;
    }

    .form-fields {
      flex-grow: 1;
    }

    .input-group {
      margin-bottom: 1.5rem;
    }

    label {
      display: block;
      margin-bottom: 0.5rem;
      font-weight: 500;
      color: #5f6368;
    }

    input[type='text'],
    input[type='email'],
    input[type='tel'],
    select,
    textarea {
      width: 100%;
      padding: 0.75rem;
      border: 1px solid #dadce0;
      font-size: 1rem;
      box-sizing: border-box;
      transition: border-color 0.2s ease;
    }

    input:focus,
    select:focus,
    textarea:focus {
      outline: none;
      border-color: #4285f4;
    }

    textarea {
      resize: vertical;
      min-height: 100px;
    }

    .button-group {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 2rem; /* Space from content above */
      padding: 1.5rem 0; /* Vertical padding */
      position: sticky;
      bottom: 0;
      background-color: #fff;
      border-top: 1px solid #dadce0;
    }

    button {
      padding: 0.75rem 1.5rem;
      border: none;
      font-size: 1rem;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.2s ease, box-shadow 0.2s ease;
    }

    .btn-next {
      background-color: #1a73e8;
      color: white;
    }

    .btn-next:hover {
      background-color: #185abc;
    }

    .btn-next:disabled {
      background-color: #e8eaed;
      color: #5f6368;
      cursor: not-allowed;
      box-shadow: none;
    }

    .btn-prev {
      background-color: #e8eaed;
      color: #5f6368;
    }
    .btn-prev:hover {
      background-color: #dadce0;
    }

    .hidden {
      display: none;
    }

    .data-points-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 1rem;
    }

    .checkbox-group {
      display: flex;
      align-items: center;
    }

    .checkbox-group input {
      margin-right: 0.5rem;
    }

    .add-data-point {
      display: flex;
      gap: 1rem;
      margin-top: 1rem;
    }

    .add-data-point input {
      flex-grow: 1;
    }

    .btn-add {
      padding: 0.5rem 1rem;
      background-color: #34a853;
      color: white;
    }

    .gender-selection {
      display: flex;
      gap: 1rem;
      margin-bottom: 1rem;
    }

    .gender-selection input[type='radio'] {
      display: none;
    }

    .gender-selection label {
      display: inline-block;
      flex-grow: 1;
      text-align: center;
      padding: 0.75rem;
      border: 1px solid #dadce0;
      cursor: pointer;
      margin-bottom: 0;
    }

    .gender-selection input[type='radio']:checked + label {
      background-color: #e8f0fe;
      border-color: #1a73e8;
      color: #1a73e8;
      font-weight: 500;
    }

    .voice-selection {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .voice-selection label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border: 1px solid #dadce0;
      padding: 0.75rem;
      cursor: pointer;
      flex-grow: 1;
    }
    .voice-selection input[type='radio'] {
      display: none;
    }
    .voice-selection input[type='radio']:checked + label {
      background-color: #e8f0fe;
      border-color: #1a73e8;
      color: #1a73e8;
    }
    .voice-preview-btn {
      background: transparent;
      border: none;
      padding: 0;
      cursor: pointer;
      margin-left: auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #5f6368;
      line-height: 0;
      width: 22px;
      height: 22px;
    }
    .voice-preview-btn:hover {
      color: #1a73e8;
    }
    .voice-preview-btn:disabled {
      cursor: default;
      color: #5f6368;
    }

    .voice-preview-btn svg {
      width: 22px;
      height: 22px;
    }

    .voice-preview-btn .spinner {
      width: 18px;
      height: 18px;
      border: 2px solid rgba(26, 115, 232, 0.3);
      border-top-color: #1a73e8;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }

    /* Test Agent Styles */
    .test-agent-container {
      text-align: center;
      display: flex;
      flex-direction: column;
    }

    .visualizer-container {
      position: relative;
      width: 100%;
      height: 300px;
      background: #fff;
      border: 1px solid #fff;
      overflow: hidden;
      margin-bottom: 1.5rem;
    }

    #status {
      position: absolute;
      bottom: 10px;
      left: 0;
      right: 0;
      z-index: 10;
      text-align: center;
      color: #333;
      font-size: 0.9rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .loading-indicator {
      font-style: italic;
      animation: pulse 1.5s ease-in-out infinite;
    }

    @keyframes pulse {
      0%,
      100% {
        opacity: 0.6;
      }
      50% {
        opacity: 1;
      }
    }

    .controls {
      z-index: 10;
      position: absolute;
      bottom: 20px;
      left: 0;
      right: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
    }

    .controls button {
      outline: none;
      border: none;
      width: 64px;
      height: 64px;
      border-radius: 50%;
      cursor: pointer;
      font-size: 28px;
      padding: 0;
      margin: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.2s ease, transform 0.1s ease;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      color: white;
    }

    .controls button:active {
      transform: scale(0.95);
    }

    .controls button#start {
      background-color: #34a853; /* Green */
    }
    .controls button#start:hover {
      background-color: #1e8e3e; /* Darker green */
    }

    .controls button#stop {
      background-color: #ea4335; /* Red */
    }
    .controls button#stop:hover {
      background-color: #d93025; /* Darker red */
    }

    .controls button[disabled] {
      opacity: 0.5;
      cursor: not-allowed;
      background-color: #e8eaed !important;
      color: #5f6368;
      box-shadow: none;
    }

    .test-prompt-container {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
    }
    .test-prompt-container textarea {
      flex-grow: 1;
      resize: vertical;
      min-height: 50px;
      height: 50px;
    }
    .btn-send {
      background-color: #1a73e8;
      color: white;
      white-space: nowrap;
    }
    .btn-send:hover {
      background-color: #185abc;
    }
    .btn-send:disabled {
      background-color: #e8eaed;
      color: #5f6368;
      cursor: not-allowed;
    }

    .loading-suggestions {
      text-align: center;
      padding: 2rem;
      color: #5f6368;
      font-style: italic;
    }

    .slideshow-container {
      position: relative;
      height: 40px;
      overflow: hidden;
      box-sizing: border-box;
      margin-bottom: 1rem;
    }

    .slide {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transition: opacity 0.5s ease-in-out;
      font-size: 1rem;
      gap: 1rem;
      padding: 0 1rem;
      box-sizing: border-box;
      text-align: center;
    }

    .slide.active {
      opacity: 1;
    }

    .slide-emoji {
      font-size: 1.5rem;
      flex-shrink: 0;
    }

    .slide-text {
      color: #202124;
      font-weight: 500;
    }

    .btn-watch-video {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background-color: transparent;
      border: none;
      color: #1a73e8;
      font-weight: 500;
      cursor: pointer;
      font-size: 0.9rem;
      padding: 8px 12px;
      transition: background-color 0.2s ease;
    }

    .btn-watch-video:hover {
      background-color: #e8f0fe;
    }

    .video-modal-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background-color: rgba(0, 0, 0, 0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      backdrop-filter: blur(4px);
    }

    .video-modal-content {
      position: relative;
      width: 90%;
      max-width: 900px;
      aspect-ratio: 16 / 9;
      background-color: #000;
    }

    .video-modal-content video {
      width: 100%;
      height: 100%;
    }

    .close-video-btn {
      position: absolute;
      top: -32px;
      right: -8px;
      background: transparent;
      border: none;
      color: #fff;
      font-size: 2.5rem;
      font-weight: 300;
      line-height: 1;
      cursor: pointer;
      padding: 4px;
      opacity: 0.8;
      transition: opacity 0.2s ease;
    }

    .close-video-btn:hover {
      opacity: 1;
    }

    /* Dashboard Styles */
    .dashboard-content {
      display: flex;
      flex-grow: 1;
      gap: 2rem;
      overflow-y: hidden; /* Prevent double scrollbars */
      min-height: 0;
    }

    .no-sessions-message {
      width: 100%;
      text-align: center;
      color: #5f6368;
      padding-top: 4rem;
      align-self: center;
    }

    .session-list {
      flex: 0 0 250px;
      border-right: 1px solid #dadce0;
      padding-right: 1.5rem;
      overflow-y: auto;
    }

    .session-item {
      padding: 0.75rem;
      cursor: pointer;
      margin-bottom: 0.5rem;
      font-size: 0.9rem;
      border: 1px solid transparent;
    }

    .session-item:hover {
      background-color: #f1f3f4;
    }

    .session-item.active {
      background-color: #e8f0fe;
      color: #1a73e8;
      font-weight: 500;
      border-color: #d2e3fc;
    }

    .session-details {
      flex-grow: 1;
      overflow-y: auto;
      padding-right: 0.5rem;
    }

    .details-section {
      margin-bottom: 2rem;
    }

    .table-scroll-container {
      /* This will be the scrollable container on mobile */
    }

    .structured-data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }

    .structured-data-table th,
    .structured-data-table td {
      border: 1px solid #dadce0;
      padding: 0.75rem;
      text-align: left;
    }

    .structured-data-table th {
      background-color: #f8f9fa;
      font-weight: 500;
    }

    .transcript-log {
      background-color: #f8f9fa;
      border: 1px solid #e8eaed;
      padding: 1rem;
      max-height: 400px;
      overflow-y: auto;
      font-size: 0.9rem;
    }

    .transcript-turn {
      margin-bottom: 1rem;
      line-height: 1.5;
    }

    .turn-user strong {
      color: #34a853;
    }

    .turn-agent strong {
      color: #1a73e8;
    }

    .call-screen-footer {
      justify-content: center;
      border-top: none;
    }

    .btn-end-call {
      background-color: #ea4335;
      color: white;
      width: 72px;
      height: 72px;
      border-radius: 50%;
      font-size: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      transition: background-color 0.2s ease, transform 0.1s ease;
    }
    .btn-end-call:hover {
      background-color: #d93025;
    }
    .btn-end-call:active {
      transform: scale(0.95);
    }

    @media (max-width: 768px) {
      /* General layout adjustments for mobile */
      .form-container,
      .library-container,
      .dashboard-container {
        padding: 2rem 1rem; /* Reduce horizontal padding */
        min-height: 100vh;
        box-sizing: border-box;
      }

      h2 {
        font-size: 1.5rem;
      }

      .data-points-list {
        grid-template-columns: 1fr;
      }

      /* Responsive dashboard layout */
      .dashboard-content {
        flex-direction: column;
        overflow-y: visible; /* Allow parent to scroll */
        gap: 1.5rem;
      }

      .session-list {
        flex-basis: auto;
        border-right: none;
        padding-right: 0;
        border-bottom: 1px solid #dadce0;
        padding-bottom: 1rem;
        max-height: 30vh; /* Give it a max height and let it scroll */
      }

      .session-details {
        overflow-y: visible;
        padding-right: 0;
      }

      .table-scroll-container {
        max-height: 40vh;
        overflow-y: auto;
        border: 1px solid #e8eaed;
      }

      /* Responsive Key Information Table */
      .structured-data-table {
        border: none; /* Remove table border */
      }

      .structured-data-table thead {
        /* Hide the header on mobile */
        display: none;
      }

      .structured-data-table tr {
        /* Each row becomes a block */
        display: block;
        border-bottom: 1px solid #e8eaed;
        padding: 0.75rem;
      }

      .structured-data-table tr:last-child {
        border-bottom: none;
      }

      .structured-data-table td {
        /* Cells stack vertically */
        display: block;
        border: none;
        padding: 0.25rem 0;
        text-align: left !important; /* Override any other text-align */
        word-break: break-word;
      }

      /* Style the first cell (the key) as a label */
      .structured-data-table td:first-child {
        font-weight: 500;
        color: #5f6368;
        font-size: 0.85rem;
      }

      /* Style the second cell (the value) */
      .structured-data-table td:nth-child(2) {
        font-weight: 400;
        color: #202124;
        font-size: 1rem;
      }
    }
  `;

  constructor() {
    super();
    this.client = new GoogleGenAI({
      apiKey: process.env.API_KEY,
    });
    this.loadAgents();
  }

  connectedCallback() {
    super.connectedCallback();
    this.slideInterval = window.setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % SLIDES.length;
    }, 3000); // Change slide every 3 seconds
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.slideInterval) {
      window.clearInterval(this.slideInterval);
    }
  }

  private loadAgents() {
    const savedAgents = localStorage.getItem('voice-agent-library');
    if (savedAgents) {
      this.agentLibrary = JSON.parse(savedAgents);
      this.view = this.agentLibrary.length > 0 ? 'library' : 'builder';
    } else {
      this.view = 'builder';
    }
  }

  private persistAgents() {
    localStorage.setItem(
      'voice-agent-library',
      JSON.stringify(this.agentLibrary),
    );
  }

  // Fix: Add logic to play the video when the modal opens. This is part of the fix for
  // errors on `requestUpdate` and `updateComplete`.
  protected updated(
    changedProperties: PropertyValueMap<any> | Map<PropertyKey, unknown>,
  ) {
    // If waiting for agent ends (call connects), pause ringing
    if (
      changedProperties.has('isWaitingForAgent') &&
      !this.isWaitingForAgent
    ) {
      if (this.ringingSound) {
        this.ringingSound.pause();
        this.ringingSound.currentTime = 0;
      }
    }

    // When view changes to calling, start recording
    if (
      changedProperties.has('view') &&
      this.view === 'calling' &&
      this.callAfterUpdate
    ) {
      this.callAfterUpdate = false;
      this.startRecording();
    }

    if (changedProperties.has('isVideoModalOpen') && this.isVideoModalOpen) {
      this.videoElement?.play();
    }
  }

  private handleInputChange(event: Event) {
    const {name, value, type, checked} = event.target as HTMLInputElement;
    if (type === 'checkbox') {
      const dataPoints = this.formData.dataPoints;
      if (checked) {
        if (!dataPoints.includes(name)) {
          this.formData = {...this.formData, dataPoints: [...dataPoints, name]};
        }
      } else {
        this.formData = {
          ...this.formData,
          dataPoints: dataPoints.filter((dp) => dp !== name),
        };
      }
    } else {
      this.formData = {...this.formData, [name]: value};
    }
    if (name === 'industry') {
      this.formData = {
        ...this.formData,
        subIndustry: INDUSTRIES[value][0] || '',
      };
      // Reset generated data points when industry changes, so they can be regenerated.
      this.generatedDataPoints = [];
    }
  }

  private handleGenderChange(event: Event) {
    const newGender = (event.target as HTMLInputElement).value as
      | 'Male'
      | 'Female';
    this.selectedGender = newGender;
    // Set a default voice for the new gender
    if (newGender === 'Male') {
      this.formData = {...this.formData, voice: 'Puck'};
    } else {
      this.formData = {...this.formData, voice: 'Kore'};
    }
  }

  private addCustomDataPoint() {
    if (
      this.formData.customDataPoint &&
      !this.formData.dataPoints.includes(this.formData.customDataPoint)
    ) {
      this.formData = {
        ...this.formData,
        dataPoints: [...this.formData.dataPoints, this.formData.customDataPoint],
        customDataPoint: '',
      };
    }
  }

  private async generateDataPoints() {
    // Don't regenerate if we already have suggestions
    if (this.generatedDataPoints.length > 0 || this.isGeneratingDataPoints) {
      return;
    }
    this.isGeneratingDataPoints = true;

    try {
      const prompt = `For a company in the "${this.formData.industry}" industry, specifically focusing on "${this.formData.subIndustry}", what are 5 important and common data points to collect from a new customer during an initial phone call? Exclude basic contact information like 'Name', 'Phone Number', and 'Email'. Return the answer as a JSON array of strings. For example: ["Point 1", "Point 2"].`;

      const response = await this.client.models.generateContent({
        model: 'gemini-flash-lite-latest',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
            },
          },
        },
      });

      const jsonStr = response.text.trim();
      const points = JSON.parse(jsonStr);
      this.generatedDataPoints = points;
      // Pre-select the generated points for the user
      this.formData = {
        ...this.formData,
        dataPoints: [...new Set([...this.formData.dataPoints, ...points])],
      };
    } catch (e) {
      console.error('Error generating data points:', e);
      this.updateError('Could not generate suggestions. Using defaults.');
      // Fallback to existing hardcoded data
      this.generatedDataPoints =
        INDUSTRY_DATA_POINTS[this.formData.industry] || [];
      this.formData = {
        ...this.formData,
        dataPoints: [
          ...new Set([...this.formData.dataPoints, ...this.generatedDataPoints]),
        ],
      };
    } finally {
      this.isGeneratingDataPoints = false;
    }
  }

  private async nextStep() {
    try {
      // Prepare step data to save
      const stepData = {
        ...this.formData,
        selectedGender: this.selectedGender,
        timestamp: new Date().toISOString()
      };

      // For step 1, ensure we have required fields
      if (this.currentStep === 1) {
        if (!this.formData.companyName || !this.formData.industry || !this.formData.subIndustry) {
          this.updateError('Please fill in all required fields before proceeding.');
          return;
        }
      }

      // Log the current step data (saving to local state only)
      console.log('Processing step', this.currentStep, 'data:', stepData);

      // Proceed to next step
      if (this.currentStep < 4) {
        if (this.currentStep === 1) {
          // When moving from step 1 to 2, generate suggestions
          this.generateDataPoints();
        }
        if (this.currentStep === 2) {
          // After data points step, generate custom prompts
          await this.generatePrompts();
        }
        this.currentStep++;
      }

      // Log the current state for debugging
      console.log('Form data after step', this.currentStep, ':', this.formData);
    } catch (error) {
      console.error('Error in nextStep:', error);
      this.updateError('An error occurred while saving your progress.');
    }
  }

  private prevStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
    }
  }

  private generateFallbackPrompts() {
    const dataPointsStr = this.formData.dataPoints.join(', ');
    const instructions = `You are a helpful and friendly receptionist for ${this.formData.companyName}, a ${this.formData.subIndustry} company in the ${this.formData.industry} industry. Your role is: "${this.formData.agentType}". Your primary goal is to capture the following information from the caller: ${dataPointsStr}. Be polite and efficient.`;
    const greeting = `Thank you for calling ${this.formData.companyName}.`;

    this.formData = {
      ...this.formData,
      customInstructions: instructions,
      greetingMessage: greeting,
    };
  }

  private async generatePrompts() {
    this.isGeneratingPrompts = true;
    try {
      const dataPointsStr = this.formData.dataPoints.join(', ');
      const prompt = `
        You are creating the personality for a voice agent.
        The agent is for a company called "${this.formData.companyName}".
        It's a "${this.formData.subIndustry}" company in the "${this.formData.industry}" industry.
        The agent's role is: "${this.formData.agentType}".
        The agent's main job is to collect these data points: ${dataPointsStr}.

        Please generate:
        1. A "system instruction" that tells the AI how to behave based on its role. It should be friendly, professional, and efficient. The instruction must start with "You are a professional voice agent for ${this.formData.companyName}." Do not give the agent a name.
        2. A "greeting message" for the agent to say when a call starts. For example: "Thank you for calling ${this.formData.companyName}.". The agent should not introduce itself by name.

        Return the response as a single JSON object with two keys: "customInstructions" and "greetingMessage".
        `;

      const response = await this.client.models.generateContent({
        model: 'gemini-flash-lite-latest',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              customInstructions: {type: Type.STRING},
              greetingMessage: {type: Type.STRING},
            },
            required: ['customInstructions', 'greetingMessage'],
          },
        },
      });

      const jsonStr = response.text.trim();
      const prompts = JSON.parse(jsonStr);
      this.formData = {
        ...this.formData,
        customInstructions: prompts.customInstructions,
        greetingMessage: prompts.greetingMessage,
      };
    } catch (e) {
      console.error('Error generating prompts:', e);
      this.updateError('Could not generate prompts. Using defaults.');
      this.generateFallbackPrompts();
    } finally {
      this.isGeneratingPrompts = false;
    }
  }

  private async initSession() {
    const model = 'gemini-2.5-flash-native-audio-preview-09-2025';
    this.outputNode.connect(this.outputAudioContext.destination);

    try {
      const agentData = this.callingAgent ?? this.formData;
      const config = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {voiceName: agentData.voice},
          },
        },
        systemInstruction: `${agentData.customInstructions} Your first response should be to greet the user with: "${agentData.greetingMessage}"`,
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      };

      this.sessionPromise = this.client.live.connect({
        model: model,
        callbacks: {
          onopen: () => {
            this.updateStatus('🔴 Live Call...');
            this.isWaitingForAgent = false;

            const source = this.inputAudioContext.createMediaStreamSource(
              this.mediaStream,
            );

            this.scriptProcessorNode = this.inputAudioContext.createScriptProcessor(
              4096,
              1,
              1,
            );

            this.scriptProcessorNode.onaudioprocess = (audioProcessingEvent) => {
              const inputData =
                audioProcessingEvent.inputBuffer.getChannelData(0);
              this.sessionPromise.then((session) => {
                session.sendRealtimeInput({media: createBlob(inputData)});
              });
            };

            source.connect(this.scriptProcessorNode);
            source.connect(this.inputNode);
            this.scriptProcessorNode.connect(this.inputAudioContext.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.toolCall) {
              console.log('Tool call received:', message.toolCall);
            }

            const audio =
              message.serverContent?.modelTurn?.parts[0]?.inlineData;

            if (audio) {
              this.nextStartTime = Math.max(
                this.nextStartTime,
                this.outputAudioContext.currentTime,
              );

              const audioBuffer = await decodeAudioData(
                decode(audio.data),
                this.outputAudioContext,
                24000,
                1,
              );
              const source = this.outputAudioContext.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(this.outputNode);
              source.addEventListener('ended', () => {
                this.sources.delete(source);
              });

              source.start(this.nextStartTime);
              this.nextStartTime = this.nextStartTime + audioBuffer.duration;
              this.sources.add(source);
            }

            if (message.serverContent?.outputTranscription) {
              this.currentOutputTranscription +=
                message.serverContent.outputTranscription.text;
            }
            if (message.serverContent?.inputTranscription) {
              this.currentInputTranscription +=
                message.serverContent.inputTranscription.text;
            }

            if (message.serverContent?.turnComplete) {
              if (this.currentInputTranscription.trim()) {
                this.currentTranscript.push({
                  speaker: 'user',
                  text: this.currentInputTranscription.trim(),
                });
              }
              if (this.currentOutputTranscription.trim()) {
                this.currentTranscript.push({
                  speaker: 'agent',
                  text: this.currentOutputTranscription.trim(),
                });
              }
              this.currentInputTranscription = '';
              this.currentOutputTranscription = '';
            }

            const interrupted = message.serverContent?.interrupted;
            if (interrupted) {
              for (const source of this.sources.values()) {
                source.stop();
                this.sources.delete(source);
              }
              this.nextStartTime = 0;
            }
          },
          onerror: (e: ErrorEvent) => {
            this.updateError(e.message);
          },
          onclose: (e: CloseEvent) => {
            this.updateStatus('Connection closed.');
          },
        },
        config: config,
      });
      this.session = await this.sessionPromise;
    } catch (e) {
      console.error(e);
      this.updateError(`Failed to initialize session: ${e.message}`);
    }
  }

  private updateStatus(msg: string) {
    this.status = msg;
    this.error = '';
  }

  private updateError(msg: string) {
    this.error = msg;
  }

  private async startRecording() {
    if (this.isRecording) return;
    this.isRecording = true;
    this.isWaitingForAgent = true;

    this.ringingSound?.play().catch((e) => {
      // AbortError is expected if the call connects almost instantly.
      if (e.name !== 'AbortError') {
        console.error('Audio playback failed:', e);
      }
    });

    this.inputAudioContext.resume();
    this.outputAudioContext.resume();
    this.nextStartTime = this.outputAudioContext.currentTime;

    this.updateStatus('Requesting microphone access...');

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      this.updateStatus('Microphone access granted. Connecting...');
      await this.initSession();
      this.session.sendRealtimeInput({
        text: 'Start the conversation.',
      });
    } catch (err) {
      console.error('Error starting recording:', err);
      this.updateStatus(`Error: ${err.message}`);
      this.stopRecording();
    }
  }

  private async stopRecording() {
    if (!this.isRecording) return;
    this.isRecording = false;
    this.isWaitingForAgent = false;

    this.updateStatus('Ending call...');

    if (this.scriptProcessorNode) {
      this.scriptProcessorNode.disconnect();
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
    }

    this.session?.close();
    this.session = null;
    this.sessionPromise = null;

    if (this.callingAgent && this.currentTranscript.length > 0) {
      const agentToUpdate = this.callingAgent;
      const transcriptForProcessing = [...this.currentTranscript];
      this.currentTranscript = []; // Immediately clear transcript

      const newSession = await this.processSessionTranscript(
        agentToUpdate,
        transcriptForProcessing,
      );
      if (newSession) {
        const agentIndex = this.agentLibrary.findIndex(
          (a) => a.id === agentToUpdate.id,
        );
        if (agentIndex > -1) {
          const updatedAgent = {...this.agentLibrary[agentIndex]};
          if (!updatedAgent.sessions) {
            updatedAgent.sessions = [];
          }
          updatedAgent.sessions.push(newSession);
          this.agentLibrary = [
            ...this.agentLibrary.slice(0, agentIndex),
            updatedAgent,
            ...this.agentLibrary.slice(agentIndex + 1),
          ];
          this.persistAgents();

          // Update state for currently viewed/calling agents
          if (this.callingAgent?.id === updatedAgent.id) {
            this.callingAgent = updatedAgent;
          }
          if (this.dashboardAgent?.id === updatedAgent.id) {
            this.dashboardAgent = updatedAgent;
          }
        }
      }
    }

    this.updateStatus('Ready to test. Click Start to begin again.');
  }

  private async startOver() {
    await this.stopRecording();
    this.resetForm();
    this.currentStep = 1;
    this.view = 'builder';
  }

  private resetForm() {
    this.formData = {...DEFAULT_FORM_DATA};
    this.selectedGender = 'Male';
    this.editingAgentId = null;
    this.generatedDataPoints = [];
    this.callingAgent = null;
  }

  private handleTestPromptChange(e: Event) {
    this.testPrompt = (e.target as HTMLTextAreaElement).value;
  }

  private sendTestPrompt() {
    if (!this.session || !this.isRecording) {
      this.updateError('You must start the agent first.');
      return;
    }
    if (!this.testPrompt.trim()) {
      return;
    }
    this.session.sendRealtimeInput({
      text: this.testPrompt,
    });
    this.testPrompt = '';
  }

  private async generateAgentSummary(
    agentData: Omit<typeof DEFAULT_FORM_DATA, 'customDataPoint'>,
  ): Promise<string> {
    try {
      const dataPointsStr = agentData.dataPoints.join(', ');
      const prompt = `
            Briefly summarize the role of an AI voice agent in one short sentence (max 15 words).
            The agent's instructions are: "${agentData.customInstructions}".
            It needs to collect these data points: ${dataPointsStr}.
            Example: "A friendly receptionist for a roofing company that books appointments and provides quotes."
        `;
      const response = await this.client.models.generateContent({
        model: 'gemini-flash-lite-latest',
        contents: prompt,
      });
      return response.text.trim();
    } catch (e) {
      console.error('Error generating agent summary:', e);
      // Fallback summary
      return `A helpful assistant for ${agentData.subIndustry}.`;
    }
  }

  private async processSessionTranscript(
    agentData: Omit<Agent, 'id' | 'sessions' | 'summary'>,
    transcript: {speaker: 'user' | 'agent'; text: string}[],
  ): Promise<CallSession | null> {
    if (transcript.length === 0) return null;

    let structuredData: Record<string, string> = {};
    try {
      const fullTranscript = transcript
        .map((t) => `${t.speaker === 'user' ? 'Caller' : 'Agent'}: ${t.text}`)
        .join('\n');
      const dataPointsToExtract = agentData.dataPoints;

      const properties: Record<string, {type: Type; description: string}> = {};
      dataPointsToExtract.forEach((point) => {
        properties[point] = {
          type: Type.STRING,
          description: `The value for "${point}" extracted from the conversation.`,
        };
      });

      const prompt = `
          Extract the following pieces of information from this call transcript.
          If a piece of information is not mentioned, leave its value as an empty string.
          Transcript:
          ---
          ${fullTranscript}
          ---
      `;

      const response = await this.client.models.generateContent({
        model: 'gemini-flash-lite-latest',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties,
          },
        },
      });

      structuredData = JSON.parse(response.text);
    } catch (e) {
      console.error('Failed to extract structured data:', e);
      agentData.dataPoints.forEach((dp) => {
        structuredData[dp] = 'N/A';
      });
    }

    return {
      id: Date.now().toString(),
      timestamp: Date.now(),
      transcript,
      structuredData,
    };
  }

  private async saveAgent() {
    // Stop any active test call before saving.
    if (this.isRecording) {
      await this.stopRecording();
    }

    this.isSavingAgent = true;
    const testTranscript = [...this.currentTranscript];
    this.currentTranscript = [];

    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const {customDataPoint, ...agentData} = this.formData;
      
      // Generate a summary of the agent
      const summary = await this.generateAgentSummary(agentData);

      // Process the test session if there is one
      let sessionFromTest: CallSession | null = null;
      if (testTranscript.length > 0) {
        sessionFromTest = await this.processSessionTranscript(
          {...agentData, selectedGender: this.selectedGender},
          testTranscript,
        );
      }

      // Prepare agent data for Supabase
      const agentToSave = {
        // Basic company info
        companyName: agentData.companyName,
        industry: agentData.industry,
        subIndustry: agentData.subIndustry,
        
        // Data collection settings
        dataPoints: agentData.dataPoints,
        
        // Agent configuration
        customInstructions: agentData.customInstructions,
        greetingMessage: agentData.greetingMessage,
        voice: agentData.voice,
        agentType: agentData.agentType,
        
        // Additional metadata
        selectedGender: this.selectedGender,
        summary: summary,
        testTranscript: testTranscript,
        
        // Include the ID if editing
        ...(this.editingAgentId && { id: this.editingAgentId })
      };

      console.log('Saving agent data:', agentToSave);
      
      // Save to Supabase
      const { data: savedAgent, error } = await saveAgent(agentToSave);
      
      if (error) {
        console.error('Supabase save error:', error);
        throw new Error('Failed to save agent to database: ' + (error.message || 'Unknown error'));
      }

      // Update local state
      if (this.editingAgentId) {
        // Update existing agent in local state
        this.agentLibrary = this.agentLibrary.map((agent) => {
          if (agent.id === this.editingAgentId) {
            return { ...agent, ...agentToSave };
          }
          return agent;
        });
      } else {
        // Add new agent to local state
        const newAgent = {
          id: savedAgent?.id || Date.now().toString(),
          ...agentToSave,
          sessions: sessionFromTest ? [sessionFromTest] : []
        };
        this.agentLibrary = [...this.agentLibrary, newAgent];
      }
      
      // Form steps are now handled by the form state, no need to clear separately
      
      this.persistAgents();
      this.resetForm();
      this.view = 'library';
    } catch (e) {
      console.error('Failed to save agent:', e);
      this.updateError(
        'There was an error saving the agent. Please try again.',
      );
    } finally {
      this.isSavingAgent = false;
    }
  }

  private async startEditing(agentToEdit: Agent) {
    await this.stopRecording();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const {id, selectedGender, summary, sessions, ...agentFormData} =
      agentToEdit;
    this.formData = {
      ...DEFAULT_FORM_DATA,
      ...agentFormData,
      customDataPoint: '', // Ensure this is reset
    };
    this.selectedGender = selectedGender;
    this.editingAgentId = id;
    this.view = 'builder';
    this.currentStep = 1;
  }

  private deleteAgent(agentId: string) {
    if (confirm('Are you sure you want to delete this agent?')) {
      this.agentLibrary = this.agentLibrary.filter(
        (agent) => agent.id !== agentId,
      );
      this.persistAgents();
    }
  }

  private async startCall(agent: Agent) {
    this.callingAgent = agent;
    this.view = 'calling';
    this.callAfterUpdate = true;
  }

  private async endCall() {
    await this.stopRecording();
    this.callingAgent = null;
    this.view = 'library';
  }

  // Fix: Refactor video playback logic to resolve errors with `requestUpdate` and `updateComplete`.
  // The logic to play the video is now handled in the `updated` lifecycle callback.
  private openVideoModal() {
    this.isVideoModalOpen = true;
  }

  private closeVideoModal() {
    this.videoElement?.pause();
    this.isVideoModalOpen = false;
  }

  private getMaleVoices(): string[] {
    return ['Puck', 'Fenrir', 'Charon'];
  }

  private getFemaleVoices(): string[] {
    return ['Kore', 'Zephyr'];
  }

  private async playPreview(voiceName: string, event: Event) {
    event.stopPropagation();
    event.preventDefault();

    if (this.playingVoice) {
      this.previewAudioSource?.stop();
      if (this.playingVoice === voiceName) {
        this.playingVoice = null;
        return;
      }
    }

    this.loadingVoice = voiceName;

    try {
      const response = await this.client.models.generateContent({
        model: 'gemini-2.5-flash-preview-tts',
        contents: [
          {parts: [{text: 'Hello, how can I help you today?'}]},
        ],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {voiceName: voiceName},
            },
          },
        },
      });

      const audioData =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (audioData) {
        const audioBuffer = await decodeAudioData(
          decode(audioData),
          this.outputAudioContext,
          24000,
          1,
        );
        this.previewAudioSource = this.outputAudioContext.createBufferSource();
        this.previewAudioSource.buffer = audioBuffer;
        this.previewAudioSource.connect(this.outputAudioContext.destination);
        this.previewAudioSource.onended = () => {
          this.playingVoice = null;
        };
        this.previewAudioSource.start(0);
        this.playingVoice = voiceName;
      }
    } catch (e) {
      console.error('Error playing voice preview:', e);
      this.updateError('Could not play voice preview.');
    } finally {
      this.loadingVoice = null;
    }
  }

  private openDashboard(agent: Agent) {
    this.dashboardAgent = agent;
    const latestSession = agent.sessions?.sort(
      (a, b) => b.timestamp - a.timestamp,
    )[0];
    this.selectedSession = latestSession || null;
    this.view = 'dashboard';
  }

  protected render() {
    switch (this.view) {
      case 'builder':
        return this.renderForm();
      case 'library':
        return this.renderLibrary();
      case 'calling':
        return this.renderCallingScreen();
      case 'dashboard':
        return this.renderDashboard();
      default:
        return this.renderForm();
    }
  }

  private renderForm() {
    const progressPercentage =
      this.currentStep > 1 ? ((this.currentStep - 1) / 3) * 100 : 0;
    return html`
      <div class="form-container">
        ${this.currentStep === 1 ? html`
          <div class="logo-container">
            <img src="https://utdrojtjfwjcvuzmkooj.supabase.co/storage/v1/object/public/content/Logoff.png" alt="Logo" class="header-logo">
          </div>
          <h2>Create Phone Agent</h2>
        ` : ''}
        <div class="slideshow-container">
          ${SLIDES.map(
            (slide, index) => html`
              <div class="slide ${this.currentSlide === index ? 'active' : ''}">
                <span class.="slide-emoji" role="img">${slide.emoji}</span>
                <span class="slide-text">${slide.text}</span>
              </div>
            `,
          )}
        </div>
        <div class="progress-bar">
          <div class="progress-line-track">
            <div
              class="progress-line-fill"
              style="width: ${progressPercentage}%"
            ></div>
          </div>
          <div class="progress-step ${this.currentStep >= 1 ? 'active' : ''}">
            <div class="step-circle">1</div>
            Business Info
          </div>
          <div class="progress-step ${this.currentStep >= 2 ? 'active' : ''}">
            <div class="step-circle">2</div>
            Data Capture
          </div>
          <div class="progress-step ${this.currentStep >= 3 ? 'active' : ''}">
            <div class="step-circle">3</div>
            Agent Persona
          </div>
          <div class="progress-step ${this.currentStep >= 4 ? 'active' : ''}">
            <div class="step-circle">4</div>
            Test & Save
          </div>
        </div>

        ${this.currentStep === 1 ? this.renderStep1() : ''}
        ${this.currentStep === 2 ? this.renderStep2() : ''}
        ${this.currentStep === 3 ? this.renderStep3() : ''}
        ${this.currentStep === 4 ? this.renderStep4() : ''}
      </div>
      ${this.isVideoModalOpen
        ? html`
            <div
              class="video-modal-backdrop"
              @click=${this.closeVideoModal}
            >
              <div
                class="video-modal-content"
                @click=${(e: Event) => e.stopPropagation()}
              >
                <video controls autoplay>
                  <source
                    src="https://utdrojtjfwjcvuzmkooj.supabase.co/storage/v1/object/public/content/Phoneagent.mp4"
                    type="video/mp4"
                  />
                  Your browser does not support the video tag.
                </video>
                <button
                  class="close-video-btn"
                  @click=${this.closeVideoModal}
                  aria-label="Close video"
                >
                  &times;
                </button>
              </div>
            </div>
          `
        : ''}
    `;
  }

  private renderStep1() {
    return html`
      <div class="form-step" data-step="1">
        <h3>Tell us about your business</h3>
        <div class="form-fields">
          <div class="input-group">
            <label for="companyName">Company Name</label>
            <input
              type="text"
              id="companyName"
              name="companyName"
              .value=${this.formData.companyName}
              @input=${this.handleInputChange}
              required
            />
          </div>
          <div class="input-group">
            <label for="industry">Industry</label>
            <select
              id="industry"
              name="industry"
              .value=${this.formData.industry}
              @change=${this.handleInputChange}
            >
              ${Object.keys(INDUSTRIES).map(
                (ind) => html`<option value=${ind}>${ind}</option>`,
              )}
            </select>
          </div>
          <div class="input-group">
            <label for="subIndustry">Sub-Industry / Service Type</label>
            <select
              id="subIndustry"
              name="subIndustry"
              .value=${this.formData.subIndustry}
              @change=${this.handleInputChange}
            >
              ${INDUSTRIES[this.formData.industry].map(
                (sub) => html`<option value=${sub}>${sub}</option>`,
              )}
            </select>
          </div>
        </div>
        <div class="button-group">
          ${
            this.agentLibrary.length > 0
              ? html`<button
                  class="btn-prev"
                  @click=${() => (this.view = 'library')}
                >
                  Back to Library
                </button>`
              : html`<div></div>`
          }
          <button class="btn-watch-video" @click=${this.openVideoModal}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="20px"
              viewBox="0 0 24 24"
              width="20px"
              fill="currentColor"
            >
              <path d="M0 0h24v24H0V0z" fill="none" />
              <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
            </svg>
            Watch demo
          </button>
          <button
            class="btn-next"
            @click=${this.nextStep}
            .disabled=${!this.formData.companyName}
          >
            Next
          </button>
        </div>
      </div>
    `;
  }

  private renderStep2() {
    const defaultPoints =
      INDUSTRY_DATA_POINTS[this.formData.industry] || [];
    const suggestedPoints = this.generatedDataPoints.filter(
      (p) => !defaultPoints.includes(p),
    );

    return html`
      <div class="form-step" data-step="2">
        <h3>What info should the agent capture?</h3>
        <div class="form-fields">
          <div class="input-group">
            <label>Standard Fields</label>
            <div class="data-points-list">
              ${[
                'Name',
                'Phone Number',
                'Email',
                'Availability',
                'Budget',
              ].map(
                (point) => html`
                  <div class="checkbox-group">
                    <input
                      type="checkbox"
                      id=${point}
                      name=${point}
                      .checked=${this.formData.dataPoints.includes(point)}
                      @change=${this.handleInputChange}
                    />
                    <label for=${point}>${point}</label>
                  </div>
                `,
              )}
            </div>
          </div>
          ${
            this.isGeneratingDataPoints
              ? html`<div class="loading-suggestions">
                  Generating suggestions...
                </div>`
              : ''
          }
          ${
            !this.isGeneratingDataPoints &&
            (defaultPoints.length > 0 || suggestedPoints.length > 0)
              ? html`
                  <div class="input-group">
                    <label>Suggested for ${this.formData.industry}</label>
                    <div class="data-points-list">
                      ${[...defaultPoints, ...suggestedPoints].map(
                        (point) => html`
                          <div class="checkbox-group">
                            <input
                              type="checkbox"
                              id=${point}
                              name=${point}
                              .checked=${this.formData.dataPoints.includes(
                                point,
                              )}
                              @change=${this.handleInputChange}
                            />
                            <label for=${point}>${point}</label>
                          </div>
                        `,
                      )}
                    </div>
                  </div>
                `
              : ''
          }
          <div class="input-group">
            <label for="customDataPoint">Add your own</label>
            <div class="add-data-point">
              <input
                type="text"
                id="customDataPoint"
                name="customDataPoint"
                placeholder="e.g., 'Reason for inquiry'"
                .value=${this.formData.customDataPoint}
                @input=${this.handleInputChange}
                @keydown=${(e: KeyboardEvent) => {
                  if (e.key === 'Enter') this.addCustomDataPoint();
                }}
              />
              <button
                class="btn-add"
                @click=${this.addCustomDataPoint}
                .disabled=${!this.formData.customDataPoint}
              >
                Add
              </button>
            </div>
          </div>
        </div>
        <div class="button-group">
          <button class="btn-prev" @click=${this.prevStep}>Previous</button>
          <button class="btn-watch-video" @click=${this.openVideoModal}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="20px"
              viewBox="0 0 24 24"
              width="20px"
              fill="currentColor"
            >
              <path d="M0 0h24v24H0V0z" fill="none" />
              <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
            </svg>
            Watch demo
          </button>
          <button class="btn-next" @click=${this.nextStep}>Next</button>
        </div>
      </div>
    `;
  }

  private renderStep3() {
    return html`
      <div class="form-step" data-step="3">
        <h3>Customize agent persona</h3>
        <div class="form-fields">
          ${
            this.isGeneratingPrompts
              ? html`<div class="loading-suggestions">
                  Generating persona...
                </div>`
              : html`
                  <div class="input-group">
                    <label for="agentType">Agent's Primary Role</label>
                    <select
                      id="agentType"
                      name="agentType"
                      .value=${this.formData.agentType}
                      @change=${this.handleInputChange}
                    >
                      ${AGENT_TYPES.map(
                        (type) => html`<option value=${type}>${type}</option>`,
                      )}
                    </select>
                  </div>
                  <div class="input-group">
                    <label for="customInstructions">System Instruction</label>
                    <textarea
                      id="customInstructions"
                      name="customInstructions"
                      placeholder="e.g., 'You are a friendly and efficient receptionist...'"
                      .value=${this.formData.customInstructions}
                      @input=${this.handleInputChange}
                    ></textarea>
                  </div>
                  <div class="input-group">
                    <label for="greetingMessage">Greeting Message</label>
                    <textarea
                      id="greetingMessage"
                      name="greetingMessage"
                      placeholder="e.g., 'Thank you for calling [Company Name]. How can I help?'"
                      .value=${this.formData.greetingMessage}
                      @input=${this.handleInputChange}
                    ></textarea>
                  </div>
                  <div class="input-group">
                    <label>Voice</label>
                    <div
                      class="gender-selection"
                      role="radiogroup"
                      aria-label="Select voice gender"
                    >
                      <input
                        type="radio"
                        id="gender-male"
                        name="gender"
                        value="Male"
                        .checked=${this.selectedGender === 'Male'}
                        @change=${this.handleGenderChange}
                      />
                      <label for="gender-male">Male</label>
                      <input
                        type="radio"
                        id="gender-female"
                        name="gender"
                        value="Female"
                        .checked=${this.selectedGender === 'Female'}
                        @change=${this.handleGenderChange}
                      />
                      <label for="gender-female">Female</label>
                    </div>
                    <div
                      class="voice-selection"
                      role="radiogroup"
                      aria-label="Select a voice"
                    >
                      ${(this.selectedGender === 'Male'
                        ? this.getMaleVoices()
                        : this.getFemaleVoices()
                      ).map(
                        (voice) => html`
                          <input
                            type="radio"
                            id="voice-${voice}"
                            name="voice"
                            value=${voice}
                            .checked=${this.formData.voice === voice}
                            @change=${this.handleInputChange}
                          />
                          <label for="voice-${voice}">
                            <span>${voice}</span>
                            <button
                              class="voice-preview-btn"
                              @click=${(e: Event) => this.playPreview(voice, e)}
                              .disabled=${this.loadingVoice !== null}
                              aria-label="Play voice preview"
                            >
                              ${
                                this.loadingVoice === voice
                                  ? html`<div class="spinner"></div>`
                                  : this.playingVoice === voice
                                    ? html`<svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                      >
                                        <path
                                          d="M0 0h24v24H0V0z"
                                          fill="none"
                                        />
                                        <path
                                          d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"
                                        />
                                      </svg>`
                                    : html`<svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                      >
                                        <path
                                          d="M0 0h24v24H0V0z"
                                          fill="none"
                                        />
                                        <path
                                          d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z"
                                        />
                                      </svg>`
                              }
                            </button>
                          </label>
                        `,
                      )}
                    </div>
                  </div>
                `
          }
        </div>
        <div class="button-group">
          <button class="btn-prev" @click=${this.prevStep}>Previous</button>
          <button class="btn-watch-video" @click=${this.openVideoModal}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="20px"
              viewBox="0 0 24 24"
              width="20px"
              fill="currentColor"
            >
              <path d="M0 0h24v24H0V0z" fill="none" />
              <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
            </svg>
            Watch demo
          </button>
          <button
            class="btn-next"
            @click=${this.nextStep}
            .disabled=${this.isGeneratingPrompts}
          >
            Next
          </button>
        </div>
      </div>
    `;
  }

  private renderStep4() {
    return html`
      <div class="form-step" data-step="4">
        <h3>Test your agent</h3>
        <div class="test-agent-container">
          <div class="visualizer-container">
            <gdm-live-audio-visuals-3d
              .inputNode=${this.inputNode}
              .outputNode=${this.outputNode}
            ></gdm-live-audio-visuals-3d>
            <div id="status">
              ${this.isWaitingForAgent
                ? html`<span class="loading-indicator">${this.status}</span>`
                : this.status}
            </div>
            <div class="controls">
              <button
                id="start"
                @click=${this.startRecording}
                ?disabled=${this.isRecording}
                title="Start"
              >
                📞
              </button>
              <button
                id="stop"
                @click=${this.stopRecording}
                ?disabled=${!this.isRecording}
                title="Stop"
              >
                🛑
              </button>
            </div>
          </div>
          <div class="test-prompt-container">
            <textarea
              id="test-prompt"
              placeholder="Or type a message to the agent..."
              .value=${this.testPrompt}
              @input=${this.handleTestPromptChange}
              .disabled=${!this.isRecording}
            ></textarea>
            <button
              class="btn-send"
              @click=${this.sendTestPrompt}
              .disabled=${!this.isRecording || !this.testPrompt.trim()}
            >
              Send
            </button>
          </div>
        </div>
        <div class="button-group">
          <button class="btn-prev" @click=${this.prevStep}>Previous</button>
          <button class="btn-watch-video" @click=${this.openVideoModal}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="20px"
              viewBox="0 0 24 24"
              width="20px"
              fill="currentColor"
            >
              <path d="M0 0h24v24H0V0z" fill="none" />
              <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
            </svg>
            Watch demo
          </button>
          <button
            class="btn-next"
            @click=${this.saveAgent}
            .disabled=${this.isSavingAgent}
          >
            ${this.isSavingAgent
              ? 'Saving...'
              : this.editingAgentId
                ? 'Save Changes'
                : 'Save Agent'}
          </button>
        </div>
        <audio
          id="ringing-sound"
          src="https://cdn.pixabay.com/download/audio/2024/12/05/audio_e7de82c898.mp3?filename=old-phone-ring-272648.mp3"
          loop
        ></audio>
      </div>
    `;
  }

  renderLibrary() {
    return html`
      <div class="library-container">
        <div class="logo-container">
          <img src="https://utdrojtjfwjcvuzmkooj.supabase.co/storage/v1/object/public/content/Logoff.png" alt="Logo" class="header-logo">
        </div>
        <div class="library-header">
          <h2>My Voice Agents</h2>
        </div>
        ${this.agentLibrary.length === 0
          ? html`
              <div class="empty-library-message">
                <h3>Your agent library is empty.</h3>
                <p>Create your first voice agent to see it here.</p>
              </div>
            `
          : ''}
        <div class="agent-grid">
          <button class="create-new-card" @click=${() => this.startOver()}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="48px"
              viewBox="0 0 24 24"
              width="48px"
              fill="currentColor"
            >
              <path d="M0 0h24v24H0V0z" fill="none" />
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
            </svg>
            Create New Agent
          </button>
          ${this.agentLibrary.map(
            (agent) => html`
              <div class="agent-card">
                <div>
                  <div class="card-header">
                    <span class="card-emoji"
                      >${INDUSTRY_EMOJIS[agent.industry]}</span
                    >
                    <h4 class="card-title">${agent.companyName}</h4>
                  </div>
                  <div class="card-details">
                    <span>${agent.subIndustry}</span>
                    <span class="card-summary">${agent.summary}</span>
                    <span>Captures: ${agent.dataPoints.join(', ')}</span>
                    <span>Voice: ${agent.voice} (${agent.selectedGender})</span>
                    <span>Number Assigned: N/A</span>
                  </div>
                </div>
                <div class="card-actions">
                  <div class="card-footer">
                    <button
                      class="card-btn card-btn-call"
                      title="Call Agent"
                      @click=${() => this.startCall(agent)}
                    >
                      Call
                    </button>
                    <button
                      class="card-btn card-btn-edit"
                      @click=${() => this.startEditing(agent)}
                    >
                      Edit
                    </button>
                    <button
                      class="card-btn card-btn-delete"
                      @click=${() => this.deleteAgent(agent.id)}
                    >
                      Delete
                    </button>
                  </div>
                  <button
                    class="card-btn-dashboard"
                    @click=${() => this.openDashboard(agent)}
                  >
                    Dashboard
                  </button>
                  <button 
                    class="card-btn-assign"
                    @click=${() => window.open('https://buy.stripe.com/bJe5kD3eAaExgzH6R4eEo1h', '_blank')}
                  >
                    Assign Number
                  </button>
                </div>
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }

  private renderCallingScreen() {
    const agent = this.callingAgent;
    if (!agent) return html``;

    return html`
      <div class="form-container">
        <h2>Calling ${agent.companyName}...</h2>
        <div class="test-agent-container">
          <div class="visualizer-container">
            <gdm-live-audio-visuals-3d
              .inputNode=${this.inputNode}
              .outputNode=${this.outputNode}
            ></gdm-live-audio-visuals-3d>
            <div id="status">
              ${this.isWaitingForAgent
                ? html`<span class="loading-indicator">${this.status}</span>`
                : this.status}
            </div>
          </div>
          <div class="button-group call-screen-footer">
            <button
              class="btn-end-call"
              @click=${this.endCall}
              title="End Call"
            >
              🛑
            </button>
          </div>
        </div>
        <audio
          id="ringing-sound"
          src="https://cdn.pixabay.com/download/audio/2024/12/05/audio_e7de82c898.mp3?filename=old-phone-ring-272648.mp3"
          loop
        ></audio>
      </div>
    `;
  }

  renderDashboard() {
    const agent = this.dashboardAgent;
    if (!agent) return html``;
    const sortedSessions =
      agent.sessions?.sort((a, b) => b.timestamp - a.timestamp) || [];

    return html`
      <div class="dashboard-container">
        <div class="library-header">
          <h2>${agent.companyName} Dashboard</h2>
        </div>
        <div class="dashboard-content">
          ${sortedSessions.length === 0
            ? html` <div class="no-sessions-message">
                <h3>No call history for this agent yet.</h3>
                <p>
                  Calls made from the library or tests during agent creation
                  will appear here.
                </p>
              </div>`
            : html`
                <div class="session-list">
                  <h3>Call History</h3>
                  ${sortedSessions.map(
                    (session) => html`
                      <div
                        class="session-item ${this.selectedSession?.id ===
                        session.id
                          ? 'active'
                          : ''}"
                        @click=${() => (this.selectedSession = session)}
                      >
                        ${new Date(session.timestamp).toLocaleString()}
                      </div>
                    `,
                  )}
                </div>
                <div class="session-details">
                  ${this.selectedSession
                    ? html`
                        <h3>
                          Call Details for
                          ${new Date(
                            this.selectedSession.timestamp,
                          ).toLocaleString()}
                        </h3>
                        <div class="details-section">
                          <h4>Key Information</h4>
                          <div class="table-scroll-container">
                            <table class="structured-data-table">
                              <thead>
                                <tr>
                                  <th>Data Point</th>
                                  <th>Value</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${Object.entries(
                                  this.selectedSession.structuredData,
                                ).map(
                                  ([key, value]) => html`
                                    <tr>
                                      <td>${key}</td>
                                      <td>${value || 'N/A'}</td>
                                    </tr>
                                  `,
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                        <div class="details-section">
                          <h4>Full Transcript</h4>
                          <div class="transcript-log">
                            ${this.selectedSession.transcript.map(
                              (turn) => html`
                                <div
                                  class="transcript-turn turn-${turn.speaker}"
                                >
                                  <strong
                                    >${
                                      turn.speaker === 'user'
                                        ? 'Caller'
                                        : 'Agent'
                                    }:</strong
                                  >
                                  ${turn.text}
                                </div>
                              `,
                            )}
                          </div>
                        </div>
                      `
                    : html`<p>Select a session to view its details.</p>`}
                </div>
              `}
        </div>
        <div class="button-group">
          <button class="btn-prev" @click=${() => (this.view = 'library')}>
            Back to Library
          </button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'gdm-live-audio': GdmLiveAudio;
  }
}