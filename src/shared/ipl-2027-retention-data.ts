import { OFFICIAL_IPL_FRANCHISES } from './constants';

export const IPL_2027_INITIAL_PURSE_INR = 130_00_00_000;

export type Ipl2027RetentionCategory = 'RETAINED' | 'TRADED_IN';

export interface Ipl2027OfficialRetainedPlayer {
  playerId: string;
  fullName: string;
  retentionCategory: Ipl2027RetentionCategory;
  retentionAmountInr: number;
  isOverseas: boolean;
}

export interface Ipl2027OfficialFranchiseRetention {
  franchiseId: string;
  shortCode: string;
  initialPurseInr: number;
  retentionAdjustmentInr: number;
  retentionExpenditureInr: number;
  remainingPurseInr: number;
  retainedPlayers: Ipl2027OfficialRetainedPlayer[];
  retainedPlayerCount: number;
  overseasPlayerCount: number;
  availableSquadSlots: number;
  availableOverseasSlots: number;
}

type SourcePlayer = readonly [name: string, salaryInLakh: number, overseas?: boolean, traded?: boolean];
type SourceFranchise = {
  retentionAdjustmentLakh: number;
  remainingPurseLakh: number;
  totalMoneySpentLakh: number;
  retainedPlayerCount: number;
  overseasPlayerCount: number;
  players: readonly SourcePlayer[];
};

const sourceFranchises: Record<string, SourceFranchise> = {
  csk: {
    retentionAdjustmentLakh: 200,
    remainingPurseLakh: 2805,
    totalMoneySpentLakh: 10195,
    retainedPlayerCount: 19,
    overseasPlayerCount: 6,
    players: [
      ['Akeal Hosein', 200, true], ['Anshul Kamboj', 340], ['Ayush Mhatre', 30],
      ['Dewald Brevis', 220, true], ['Gurjapneet Singh', 220], ['Jack Edwards', 300, true, true],
      ['Jamie Overton', 150, true], ['Kartik Sharma', 1420], ['Liam Livingstone', 600, true, true],
      ['Mukesh Choudhary', 30], ['Noor Ahmad', 1000, true], ['Rahul Chahar', 520],
      ['Ramakrishna Ghosh', 30], ['Ruturaj Gaikwad', 1800], ['Sanju Samson', 1800],
      ['Sarfaraz Khan', 75], ['Shivam Dube', 1200], ['Shreyas Gopal', 30], ['Urvil Patel', 30],
    ],
  },
  dc: {
    retentionAdjustmentLakh: 550,
    remainingPurseLakh: 3950,
    totalMoneySpentLakh: 9050,
    retainedPlayerCount: 16,
    overseasPlayerCount: 4,
    players: [
      ['Ashutosh Sharma', 380], ['Auqib Dar', 840], ['Axar Patel', 1650], ['David Miller', 200, true],
      ['KL Rahul', 1400], ['Kyle Jamieson', 200, true], ['Lungisani Ngidi', 200, true],
      ['Madhav Tiwari', 40], ['Mukesh Kumar', 800], ['Prithvi Shaw', 75],
      ['Rishabh Pant', 1500, false, true], ['Sameer Rizvi', 95], ['Tripurana Vijay', 30],
      ['Tristan Stubbs', 1000, true], ['Vipraj Nigam', 50], ['Zeeshan Ansari', 40, false, true],
    ],
  },
  gt: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 875,
    totalMoneySpentLakh: 12125,
    retainedPlayerCount: 22,
    overseasPlayerCount: 6,
    players: [
      ['Anuj Rawat', 30], ['Ashok Sharma', 90], ['Glenn Phillips', 200, true],
      ['Gurnoor Singh Brar', 130], ['Harshal Patel', 400, false, true], ['Jason Holder', 700, true],
      ['Jayant Yadav', 75], ['Jos Buttler', 1575, true], ['Kagiso Rabada', 1075, true],
      ['Kumar Kushagra', 65], ['Manav Suthar', 30], ['Mohammad Siraj', 1225],
      ['Mohd. Arshad Khan', 130], ['Nishant Sindhu', 30], ['Prasidh Krishna', 950],
      ['R. Sai Kishore', 200], ['Rahul Tewatia', 400], ['Rashid Khan', 1800, true],
      ['Sai Sudharsan', 850], ['Shubman Gill', 1650], ['Tom Banton', 200, true],
      ['Washington Sundar', 320],
    ],
  },
  kkr: {
    retentionAdjustmentLakh: 600,
    remainingPurseLakh: 4165,
    totalMoneySpentLakh: 8835,
    retainedPlayerCount: 17,
    overseasPlayerCount: 5,
    players: [
      ['Angkrish Raghuvanshi', 300], ['Anukul Roy', 40], ['Cameron Green', 2520, true],
      ['Finn Allen', 200, true], ['Harshit Rana', 400], ['Kartik Tyagi', 30],
      ['Manish Pandey', 75], ['Prashant Solanki', 30], ['Ramandeep Singh', 400],
      ['Rinku Singh', 1300], ['Rovman Powell', 150, true], ['Sarthak Ranjan', 30],
      ['Saurabh Dubey', 30], ['Sunil Narine', 1200, true], ['Tim Seifert', 150, true],
      ['Vaibhav Arora', 180], ['Varun Chakaravarthy', 1200],
    ],
  },
  lsg: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 4745,
    totalMoneySpentLakh: 8255,
    retainedPlayerCount: 18,
    overseasPlayerCount: 5,
    players: [
      ['Abdul Samad', 420], ['Aiden Markram', 200, true], ['Akash Singh', 30],
      ['Akshat Raghuwanshi', 220], ['Arjun Tendulkar', 30], ['Arshin Kulkarni', 30],
      ['Ayush Badoni', 400], ['Digvesh Rathi', 30], ['Josh Inglis', 860, true],
      ['Kuldeep Yadav', 1325, false, true], ['Mayank Yadav', 1100], ['Mitchell Marsh', 340, true],
      ['Mohsin Khan', 400], ['Mukul Choudhary', 260], ['Nicholas Pooran', 2100, true],
      ['Prince Yadav', 30], ['Sam Curran', 240, true, true], ['Shahbaz Ahmed', 240],
    ],
  },
  mi: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 3260,
    totalMoneySpentLakh: 9740,
    retainedPlayerCount: 16,
    overseasPlayerCount: 6,
    players: [
      ['Arshdeep Singh', 1800, false, true], ['Ashwani Kumar', 30], ['Corbin Bosch', 75, true],
      ['Jasprit Bumrah', 1800], ['Mitchell Santner', 200, true], ['Naman Dhir', 525],
      ['Quinton de Kock', 100, true], ['Raghu Sharma', 30], ['Raj Angad Bawa', 30],
      ['Rohit Sharma', 1630], ['Ryan Rickelton', 100, true], ['Shardul Thakur', 200],
      ['Sherfane Rutherford', 260, true], ['Suryakumar Yadav', 1635], ['Tilak Varma', 800],
      ['Will Jacks', 525, true],
    ],
  },
  pbks: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 1860,
    totalMoneySpentLakh: 11140,
    retainedPlayerCount: 19,
    overseasPlayerCount: 6,
    players: [
      ['Azmatullah Omarzai', 240, true], ['Ben Dwarshuis', 440, true],
      ['Cooper Connolly', 300, true], ['Hardik Pandya', 1800, false, true],
      ['Harnoor Pannu', 30], ['Harpreet Brar', 150], ['Marco Jansen', 700, true],
      ['Marcus Stoinis', 1100, true], ['Musheer Khan', 30], ['Prabhsimran Singh', 400],
      ['Priyansh Arya', 380], ['Shashank Singh', 550], ['Shreyas Iyer', 2675],
      ['Suryansh Shedge', 30], ['Vishnu Vinod', 95], ['Vyshak Vijaykumar', 180],
      ['Xavier Bartlett', 80, true], ['Yash Thakur', 160], ['Yuzvendra Chahal', 1800],
    ],
  },
  rr: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 2705,
    totalMoneySpentLakh: 10295,
    retainedPlayerCount: 19,
    overseasPlayerCount: 5,
    players: [
      ['Aman Rao Perala', 30], ['Brijesh Sharma', 30], ['Dasun Shanaka', 200, true],
      ['Dhruv Jurel', 1400], ['Donovan Ferreira', 100, true], ['Jofra Archer', 1250, true],
      ['Lhuan-dre Pretorius', 30, true], ['Manimaran Siddharth', 75, false, true],
      ['Mohammed Shami', 800, false, true], ['Nandre Burger', 350, true], ['Ravi Bishnoi', 720],
      ['Ravindra Jadeja', 1400], ['Riyan Parag', 1400], ['Sandeep Sharma', 400],
      ['Shubham Dubey', 80], ['Sushant Mishra', 90], ['Vaibhav Sooryavanshi', 110],
      ['Yash Raj Punja', 30], ['Yashasvi Jaiswal', 1800],
    ],
  },
  rcb: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 1415,
    totalMoneySpentLakh: 11585,
    retainedPlayerCount: 20,
    overseasPlayerCount: 7,
    players: [
      ['Abhinandan Singh', 30], ['Bhuvneshwar Kumar', 1075], ['Devdutt Padikkal', 200],
      ['Jacob Duffy', 200, true], ['Jitesh Sharma', 1100], ['Jordan Cox', 75, true],
      ['Josh Hazlewood', 1250, true], ['Kanishk Chouhan', 30], ['Krunal Pandya', 575],
      ['Nuwan Thushara', 160, true], ['Phil Salt', 1150, true], ['Rajat Patidar', 1100],
      ['Rasikh Dar', 600], ['Romario Shepherd', 150, true], ['Suyash Sharma', 260],
      ['Tim David', 300, true], ['Venkatesh Iyer', 700], ['Vicky Ostwal', 30],
      ['Virat Kohli', 2100], ['Yash Dayal', 500],
    ],
  },
  srh: {
    retentionAdjustmentLakh: 0,
    remainingPurseLakh: 4015,
    totalMoneySpentLakh: 8985,
    retainedPlayerCount: 18,
    overseasPlayerCount: 5,
    players: [
      ['Abhishek Sharma', 1400], ['Aniket Verma', 30], ['Brydon Carse', 100, true],
      ['Eshan Malinga', 120, true], ['Harsh Dubey', 30], ['Heinrich Klaasen', 2300, true],
      ['Ishan Kishan', 1125], ['Khaleel Ahmed', 480, false, true], ['Krains Fuletra', 30],
      ['Nathan Ellis', 200, true, true], ['Nitish Kumar Reddy', 600], ['Pat Cummins', 1800, true],
      ['Praful Hinge', 30], ['Sakib Hussain', 30], ['Salil Arora', 150],
      ['Shivang Kumar', 30], ['Smaran Ravichandran', 30], ['T. Natarajan', 500, false, true],
    ],
  },
};

function toStablePlayerId(franchiseId: string, name: string): string {
  // The official PDF has no player IDs; this deterministic key is application-local.
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `ipl2027-retained-${franchiseId}-${slug}`;
}

export const IPL_2027_OFFICIAL_RETENTIONS: readonly Ipl2027OfficialFranchiseRetention[] =
  OFFICIAL_IPL_FRANCHISES.flatMap(franchise => {
    const source = sourceFranchises[franchise.id];
    if (!source) return [];

    const retainedPlayers = source.players.map(([fullName, salaryInLakh, isOverseas = false, traded = false]) => ({
      playerId: toStablePlayerId(franchise.id, fullName),
      fullName,
      retentionCategory: traded ? 'TRADED_IN' as const : 'RETAINED' as const,
      retentionAmountInr: salaryInLakh * 100_000,
      isOverseas,
    }));
    const retentionAdjustmentInr = source.retentionAdjustmentLakh * 100_000;
    const retentionExpenditureInr =
      retainedPlayers.reduce((sum, player) => sum + player.retentionAmountInr, 0) +
      retentionAdjustmentInr;
    const remainingPurseInr = IPL_2027_INITIAL_PURSE_INR - retentionExpenditureInr;
    const overseasPlayerCount = retainedPlayers.filter(player => player.isOverseas).length;

    return [{
      franchiseId: franchise.id,
      shortCode: franchise.short_code,
      initialPurseInr: IPL_2027_INITIAL_PURSE_INR,
      retentionAdjustmentInr,
      retentionExpenditureInr,
      remainingPurseInr,
      retainedPlayers,
      retainedPlayerCount: retainedPlayers.length,
      overseasPlayerCount,
      availableSquadSlots: 25 - retainedPlayers.length,
      availableOverseasSlots: 8 - overseasPlayerCount,
    }];
  });

export function validateIpl2027RetentionDataset(
  retentions: readonly Ipl2027OfficialFranchiseRetention[] = IPL_2027_OFFICIAL_RETENTIONS
): string[] {
  const errors: string[] = [];
  const franchisesById = new Map(retentions.map(franchise => [franchise.franchiseId, franchise]));
  const seenPlayerIds = new Set<string>();
  const seenPlayerNames = new Set<string>();

  if (retentions.length !== OFFICIAL_IPL_FRANCHISES.length) {
    errors.push(`Expected ${OFFICIAL_IPL_FRANCHISES.length} franchise retention records, found ${retentions.length}.`);
  }

  for (const official of OFFICIAL_IPL_FRANCHISES) {
    const franchise = franchisesById.get(official.id);
    if (!franchise) {
      errors.push(`Missing retention record for ${official.short_code}.`);
      continue;
    }
    const salaryTotal = franchise.retainedPlayers.reduce((sum, player) => sum + player.retentionAmountInr, 0);
    const overseasCount = franchise.retainedPlayers.filter(player => player.isOverseas).length;
    const namesInFranchise = new Set<string>();

    for (const player of franchise.retainedPlayers) {
      const nameKey = player.fullName.trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
      if (!player.playerId || !player.fullName.trim()) errors.push(`${official.short_code} has a retained player without an ID or name.`);
      if (!Number.isSafeInteger(player.retentionAmountInr) || player.retentionAmountInr < 0) {
        errors.push(`${official.short_code} has an invalid retention amount for ${player.fullName}.`);
      }
      if (seenPlayerIds.has(player.playerId) || seenPlayerNames.has(nameKey) || namesInFranchise.has(nameKey)) {
        errors.push(`Duplicate retained player allocation: ${player.fullName}.`);
      }
      seenPlayerIds.add(player.playerId);
      seenPlayerNames.add(nameKey);
      namesInFranchise.add(nameKey);
    }

    if (franchise.retainedPlayerCount !== franchise.retainedPlayers.length) {
      errors.push(`${official.short_code} retained player count does not match its roster.`);
    }
    if (franchise.retainedPlayerCount !== sourceFranchises[official.id].retainedPlayerCount) {
      errors.push(`${official.short_code} retained player count differs from the official retention PDF.`);
    }
    if (franchise.initialPurseInr !== IPL_2027_INITIAL_PURSE_INR) {
      errors.push(`${official.short_code} initial purse differs from the configured IPL 2027 purse cap.`);
    }
    if (franchise.retentionAdjustmentInr !== sourceFranchises[official.id].retentionAdjustmentLakh * 100_000) {
      errors.push(`${official.short_code} retention adjustment differs from the official retention PDF.`);
    }
    if (franchise.overseasPlayerCount !== overseasCount) {
      errors.push(`${official.short_code} overseas count does not match its roster.`);
    }
    if (franchise.overseasPlayerCount !== sourceFranchises[official.id].overseasPlayerCount) {
      errors.push(`${official.short_code} overseas player count differs from the official retention PDF.`);
    }
    if (franchise.retentionExpenditureInr !== salaryTotal + franchise.retentionAdjustmentInr) {
      errors.push(`${official.short_code} retention expenditure does not reconcile to player salaries and adjustment.`);
    }
    if (franchise.retentionExpenditureInr !== sourceFranchises[official.id].totalMoneySpentLakh * 100_000) {
      errors.push(`${official.short_code} retention expenditure differs from the official retention PDF.`);
    }
    if (franchise.remainingPurseInr !== franchise.initialPurseInr - franchise.retentionExpenditureInr) {
      errors.push(`${official.short_code} remaining purse does not reconcile.`);
    }
    if (franchise.availableSquadSlots !== 25 - franchise.retainedPlayerCount) {
      errors.push(`${official.short_code} available squad slots do not reconcile.`);
    }
    if (franchise.availableOverseasSlots !== 8 - franchise.overseasPlayerCount) {
      errors.push(`${official.short_code} available overseas slots do not reconcile.`);
    }
    if (franchise.remainingPurseInr !== sourceFranchises[official.id].remainingPurseLakh * 100_000) {
      errors.push(`${official.short_code} remaining purse differs from the official retention PDF.`);
    }
  }

  const totalRetained = retentions.reduce((sum, franchise) => sum + franchise.retainedPlayerCount, 0);
  const totalOverseas = retentions.reduce((sum, franchise) => sum + franchise.overseasPlayerCount, 0);
  const totalRetentionSpend = retentions.reduce((sum, franchise) => sum + franchise.retentionExpenditureInr, 0);
  const totalRemainingPurse = retentions.reduce((sum, franchise) => sum + franchise.remainingPurseInr, 0);
  const totalAvailableSquadSlots = retentions.reduce((sum, franchise) => sum + franchise.availableSquadSlots, 0);
  const totalAvailableOverseasSlots = retentions.reduce((sum, franchise) => sum + franchise.availableOverseasSlots, 0);
  if (totalRetained !== 184) errors.push(`Expected 184 retained players, found ${totalRetained}.`);
  if (totalOverseas !== 55) errors.push(`Expected 55 overseas retained players, found ${totalOverseas}.`);
  if (totalRetentionSpend !== 1002_05_00_000) errors.push('Total retention expenditure differs from the official retention PDF.');
  if (totalRemainingPurse !== 297_95_00_000) errors.push('Total remaining purse differs from the official retention PDF.');
  if (totalAvailableSquadSlots !== 66) errors.push(`Expected 66 available squad slots, found ${totalAvailableSquadSlots}.`);
  if (totalAvailableOverseasSlots !== 25) errors.push(`Expected 25 available overseas slots, found ${totalAvailableOverseasSlots}.`);

  return errors;
}
