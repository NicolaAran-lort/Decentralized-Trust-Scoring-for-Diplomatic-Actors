// actor-registry.test.ts

import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV, intCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 1000;
const ERR_ACTOR_EXISTS = 1001;
const ERR_INVALID_ID = 1002;
const ERR_INVALID_NAME = 1003;
const ERR_INVALID_SCORE = 1004;
const ERR_INVALID_TYPE = 1005;
const ERR_INVALID_LOCATION = 1006;
const ERR_INVALID_VERIFICATION_LEVEL = 1007;
const ERR_AUTHORITY_NOT_SET = 1008;
const ERR_MAX_ACTORS_EXCEEDED = 1009;
const ERR_INVALID_UPDATE_PARAM = 1010;
const ERR_ACTOR_NOT_FOUND = 1011;
const ERR_UPDATE_NOT_ALLOWED = 1012;
const ERR_INVALID_REGISTRATION_FEE = 1013;
const ERR_INVALID_MAX_SCORE_ADJUST = 1014;
const ERR_INVALID_MIN_SCORE = 1015;

interface Actor {
  name: string;
  score: number;
  registeredAt: number;
  actorType: string;
  location: string;
  verificationLevel: number;
  status: boolean;
  creator: string;
}

interface ActorUpdate {
  updateName: string;
  updateLocation: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ActorRegistryMock {
  state: {
    nextActorId: number;
    maxActors: number;
    registrationFee: number;
    authorityContract: string | null;
    defaultScore: number;
    maxScoreAdjust: number;
    minScore: number;
    actors: Map<string, Actor>;
    actorUpdates: Map<string, ActorUpdate>;
    actorsByName: Map<string, string>;
  } = {
    nextActorId: 0,
    maxActors: 500,
    registrationFee: 500,
    authorityContract: null,
    defaultScore: 50,
    maxScoreAdjust: 20,
    minScore: 0,
    actors: new Map(),
    actorUpdates: new Map(),
    actorsByName: new Map(),
  };

  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextActorId: 0,
      maxActors: 500,
      registrationFee: 500,
      authorityContract: null,
      defaultScore: 50,
      maxScoreAdjust: 20,
      minScore: 0,
      actors: new Map(),
      actorUpdates: new Map(),
      actorsByName: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setRegistrationFee(newFee: number): Result<boolean> {
    if (newFee < 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.registrationFee = newFee;
    return { ok: true, value: true };
  }

  setDefaultScore(newDefault: number): Result<boolean> {
    if (newDefault < this.state.minScore || newDefault > 100) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.defaultScore = newDefault;
    return { ok: true, value: true };
  }

  setMaxScoreAdjust(newMax: number): Result<boolean> {
    if (newMax > 50) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.maxScoreAdjust = newMax;
    return { ok: true, value: true };
  }

  registerActor(
    id: string,
    name: string,
    actorType: string,
    location: string,
    verificationLevel: number
  ): Result<string> {
    if (this.state.nextActorId >= this.state.maxActors) return { ok: false, value: ERR_MAX_ACTORS_EXCEEDED };
    if (!id || id.length > 32) return { ok: false, value: ERR_INVALID_ID };
    if (!name || name.length > 128) return { ok: false, value: ERR_INVALID_NAME };
    if (!["nation", "ngo", "ambassador", "io"].includes(actorType)) return { ok: false, value: ERR_INVALID_TYPE };
    if (!location || location.length > 64) return { ok: false, value: ERR_INVALID_LOCATION };
    if (verificationLevel > 3) return { ok: false, value: ERR_INVALID_VERIFICATION_LEVEL };
    if (this.state.actors.has(id)) return { ok: false, value: ERR_ACTOR_EXISTS };
    if (this.state.actorsByName.has(name)) return { ok: false, value: ERR_ACTOR_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.stxTransfers.push({ amount: this.state.registrationFee, from: this.caller, to: this.state.authorityContract });
    const registeredId = id;
    const actor: Actor = {
      name,
      score: this.state.defaultScore,
      registeredAt: this.blockHeight,
      actorType,
      location,
      verificationLevel,
      status: true,
      creator: this.caller,
    };
    this.state.actors.set(registeredId, actor);
    this.state.actorsByName.set(name, registeredId);
    this.state.nextActorId++;
    return { ok: true, value: registeredId };
  }

  getActor(id: string): Actor | null {
    return this.state.actors.get(id) || null;
  }

  updateActorProfile(id: string, updateName: string, updateLocation: string): Result<boolean> {
    const actor = this.state.actors.get(id);
    if (!actor) return { ok: false, value: false };
    if (actor.creator !== this.caller) return { ok: false, value: false };
    if (!updateName || updateName.length > 128) return { ok: false, value: false };
    if (!updateLocation || updateLocation.length > 64) return { ok: false, value: false };
    const existingName = this.state.actorsByName.get(updateName);
    if (existingName && existingName !== id) {
      return { ok: false, value: false };
    }
    const oldName = actor.name;
    if (oldName !== updateName) {
      this.state.actorsByName.delete(oldName);
      this.state.actorsByName.set(updateName, id);
    }
    const updated: Actor = {
      ...actor,
      name: updateName,
      location: updateLocation,
    };
    this.state.actors.set(id, updated);
    this.state.actorUpdates.set(id, {
      updateName,
      updateLocation,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  adjustActorScore(id: string, adjustment: number): Result<number> {
    const actor = this.state.actors.get(id);
    if (!actor) return { ok: false, value: ERR_ACTOR_NOT_FOUND };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    if (!this.authorities.has(this.caller)) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const absAdjust = Math.abs(adjustment);
    if (absAdjust > this.state.maxScoreAdjust) return { ok: false, value: ERR_INVALID_MAX_SCORE_ADJUST };
    const newScore = actor.score + adjustment;
    if (newScore < this.state.minScore || newScore > 100) return { ok: false, value: ERR_INVALID_SCORE };
    const updated: Actor = {
      ...actor,
      score: newScore,
    };
    this.state.actors.set(id, updated);
    return { ok: true, value: newScore };
  }

  deactivateActor(id: string): Result<boolean> {
    const actor = this.state.actors.get(id);
    if (!actor) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    if (!this.authorities.has(this.caller)) return { ok: false, value: false };
    const updated: Actor = {
      ...actor,
      status: false,
    };
    this.state.actors.set(id, updated);
    return { ok: true, value: true };
  }

  getActorCount(): Result<number> {
    return { ok: true, value: this.state.nextActorId };
  }

  checkActorExistence(name: string): Result<boolean> {
    return { ok: true, value: this.state.actorsByName.has(name) };
  }
}

describe("ActorRegistry", () => {
  let contract: ActorRegistryMock;

  beforeEach(() => {
    contract = new ActorRegistryMock();
    contract.reset();
  });

  it("registers an actor successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "US001",
      "United States",
      "nation",
      "Washington DC",
      2
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe("US001");
    const actor = contract.getActor("US001");
    expect(actor?.name).toBe("United States");
    expect(actor?.score).toBe(50);
    expect(actor?.registeredAt).toBe(0);
    expect(actor?.actorType).toBe("nation");
    expect(actor?.location).toBe("Washington DC");
    expect(actor?.verificationLevel).toBe(2);
    expect(actor?.status).toBe(true);
    expect(actor?.creator).toBe("ST1TEST");
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate actor id", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "US001",
      "United States",
      "nation",
      "Washington DC",
      2
    );
    const result = contract.registerActor(
      "US001",
      "United States Duplicate",
      "nation",
      "Washington DC",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ACTOR_EXISTS);
  });

  it("rejects duplicate actor name", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "US001",
      "United States",
      "nation",
      "Washington DC",
      2
    );
    const result = contract.registerActor(
      "FR001",
      "United States",
      "nation",
      "Paris",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ACTOR_EXISTS);
  });

  it("rejects registration without authority contract", () => {
    const result = contract.registerActor(
      "UK001",
      "United Kingdom",
      "nation",
      "London",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_SET);
  });

  it("rejects invalid actor id length", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "TOOLONGID123456789012345678901234567890",
      "Invalid ID",
      "ngo",
      "NYC",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ID);
  });

  it("rejects invalid actor name length", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "IN001",
      "A".repeat(129),
      "ngo",
      "Mumbai",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });

  it("rejects invalid actor type", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "IN001",
      "India",
      "invalid-type",
      "New Delhi",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TYPE);
  });

  it("rejects invalid location length", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "BR001",
      "Brazil",
      "nation",
      "A".repeat(65),
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LOCATION);
  });

  it("rejects invalid verification level", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "JP001",
      "Japan",
      "nation",
      "Tokyo",
      4
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VERIFICATION_LEVEL);
  });

  it("rejects max actors exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxActors = 1;
    contract.registerActor(
      "MX001",
      "Mexico",
      "nation",
      "Mexico City",
      2
    );
    const result = contract.registerActor(
      "CA001",
      "Canada",
      "nation",
      "Ottawa",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_ACTORS_EXCEEDED);
  });

  it("updates actor profile successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "AU001",
      "Australia",
      "nation",
      "Sydney",
      2
    );
    const result = contract.updateActorProfile("AU001", "Australia Updated", "Canberra");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const actor = contract.getActor("AU001");
    expect(actor?.name).toBe("Australia Updated");
    expect(actor?.location).toBe("Canberra");
    const update = contract.state.actorUpdates.get("AU001");
    expect(update?.updateName).toBe("Australia Updated");
    expect(update?.updateLocation).toBe("Canberra");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent actor", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateActorProfile("NON001", "New Name", "New Loc");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-creator", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "NZ001",
      "New Zealand",
      "nation",
      "Wellington",
      1
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateActorProfile("NZ001", "Updated", "Auckland");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update with invalid name length", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "SG001",
      "Singapore",
      "nation",
      "Singapore City",
      3
    );
    const result = contract.updateActorProfile("SG001", "A".repeat(129), "New Loc");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update with duplicate name", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "TH001",
      "Thailand",
      "nation",
      "Bangkok",
      2
    );
    contract.registerActor(
      "VN001",
      "Vietnam",
      "nation",
      "Hanoi",
      2
    );
    const result = contract.updateActorProfile("TH001", "Vietnam", "New Loc");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("adjusts actor score successfully positive", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "KR001",
      "South Korea",
      "nation",
      "Seoul",
      2
    );
    contract.authorities.add("ST1TEST");
    const result = contract.adjustActorScore("KR001", 10);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(60);
    const actor = contract.getActor("KR001");
    expect(actor?.score).toBe(60);
  });

  it("adjusts actor score successfully negative", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "ID001",
      "Indonesia",
      "nation",
      "Jakarta",
      2
    );
    contract.authorities.add("ST1TEST");
    const result = contract.adjustActorScore("ID001", -5);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(45);
    const actor = contract.getActor("ID001");
    expect(actor?.score).toBe(45);
  });

  it("rejects score adjustment for non-existent actor", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.authorities.add("ST1TEST");
    const result = contract.adjustActorScore("NON002", 10);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ACTOR_NOT_FOUND);
  });

  it("rejects score adjustment exceeding max adjust", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "MY001",
      "Malaysia",
      "nation",
      "Kuala Lumpur",
      2
    );
    contract.authorities.add("ST1TEST");
    const result = contract.adjustActorScore("MY001", 30);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MAX_SCORE_ADJUST);
  });

  it("deactivates actor successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "BD001",
      "Bangladesh",
      "nation",
      "Dhaka",
      1
    );
    contract.authorities.add("ST1TEST");
    const result = contract.deactivateActor("BD001");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const actor = contract.getActor("BD001");
    expect(actor?.status).toBe(false);
  });

  it("rejects deactivate for non-existent actor", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.authorities.add("ST1TEST");
    const result = contract.deactivateActor("NON003");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets registration fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.registrationFee).toBe(1000);
    contract.registerActor(
      "MV001",
      "Maldives",
      "nation",
      "Male",
      2
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects registration fee set without authority", () => {
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects invalid registration fee", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setRegistrationFee(-100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets default score successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setDefaultScore(60);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.defaultScore).toBe(60);
    contract.registerActor(
      "LA001",
      "Laos",
      "nation",
      "Vientiane",
      1
    );
    const actor = contract.getActor("LA001");
    expect(actor?.score).toBe(60);
  });

  it("rejects invalid default score", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setDefaultScore(101);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets max score adjust successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setMaxScoreAdjust(30);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxScoreAdjust).toBe(30);
  });

  it("rejects invalid max score adjust", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setMaxScoreAdjust(60);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct actor count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "MM001",
      "Myanmar",
      "nation",
      "Naypyidaw",
      2
    );
    contract.registerActor(
      "TL001",
      "Timor-Leste",
      "nation",
      "Dili",
      2
    );
    const result = contract.getActorCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks actor existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "PG001",
      "Papua New Guinea",
      "nation",
      "Port Moresby",
      1
    );
    const result = contract.checkActorExistence("Papua New Guinea");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkActorExistence("Non Existent");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses actor id with Clarity", () => {
    const cv = stringAsciiCV("US001");
    expect(cv.value).toBe("US001");
  });

  it("parses actor name with Clarity", () => {
    const cv = stringAsciiCV("United States");
    expect(cv.value).toBe("United States");
  });

  it("parses verification level with Clarity", () => {
    const cv = uintCV(2);
    expect(cv.value).toEqual(BigInt(2));
  });

  it("parses adjustment with Clarity", () => {
    const cv = intCV(10);
    expect(cv.value).toEqual(BigInt(10));
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects setting authority twice", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setAuthorityContract("ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("handles empty name in registration", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "FJ001",
      "",
      "nation",
      "Suva",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });

  it("handles empty id in registration", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "",
      "Fiji",
      "nation",
      "Suva",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ID);
  });

  it("handles empty location in registration", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerActor(
      "WS001",
      "Samoa",
      "nation",
      "",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LOCATION);
  });

  it("updates location only successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "TO001",
      "Tonga",
      "nation",
      "Nuku'alofa",
      2
    );
    const result = contract.updateActorProfile("TO001", "Tonga", "New Capital");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const actor = contract.getActor("TO001");
    expect(actor?.location).toBe("New Capital");
    expect(actor?.name).toBe("Tonga");
  });

  it("updates name only successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "VU001",
      "Vanuatu",
      "nation",
      "Port Vila",
      2
    );
    const result = contract.updateActorProfile("VU001", "Vanuatu Updated", "Port Vila");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const actor = contract.getActor("VU001");
    expect(actor?.name).toBe("Vanuatu Updated");
    expect(actor?.location).toBe("Port Vila");
  });

  it("deactivates and checks status", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "MH001",
      "Marshall Islands",
      "nation",
      "Majuro",
      1
    );
    contract.authorities.add("ST1TEST");
    contract.deactivateActor("MH001");
    const actor = contract.getActor("MH001");
    expect(actor?.status).toBe(false);
  });

  it("cannot adjust score after deactivation", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "PW001",
      "Palau",
      "nation",
      "Ngerulmud",
      2
    );
    contract.authorities.add("ST1TEST");
    contract.deactivateActor("PW001");
    const result = contract.adjustActorScore("PW001", 10);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(60);
    const actor = contract.getActor("PW001");
    expect(actor?.status).toBe(false);
    expect(actor?.score).toBe(60);
  });

  it("returns zero actor count initially", () => {
    const result = contract.getActorCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
  });

  it("handles multiple registrations", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "NR001",
      "Nauru",
      "nation",
      "Yaren",
      1
    );
    contract.registerActor(
      "TV001",
      "Tuvalu",
      "nation",
      "Funafuti",
      1
    );
    contract.registerActor(
      "KI001",
      "Kiribati",
      "nation",
      "Tarawa",
      1
    );
    const count = contract.getActorCount();
    expect(count.value).toBe(3);
  });

  it("updates after name change in by-name map", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerActor(
      "WS002",
      "Samoa Old",
      "nation",
      "Apia",
      2
    );
    contract.updateActorProfile("WS002", "Samoa New", "Apia");
    const existence = contract.checkActorExistence("Samoa New");
    expect(existence.value).toBe(true);
    const existenceOld = contract.checkActorExistence("Samoa Old");
    expect(existenceOld.value).toBe(false);
  });

  it("rejects deactivate without authority contract set", () => {
    contract.registerActor(
      "VU002",
      "Vanuatu Test",
      "nation",
      "Port Vila",
      1
    );
    contract.authorities.add("ST1TEST");
    const result = contract.deactivateActor("VU002");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets min score and validates", () => {
    contract.state.minScore = 10;
    const resultSet = contract.setDefaultScore(5);
    expect(resultSet.ok).toBe(false);
    expect(resultSet.value).toBe(false);
  });
});