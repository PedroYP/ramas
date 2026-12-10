// The care layer: general lifestyle and health advice from official sources, linked in the
// graph to conditions (HELPS_WITH) and to the rules whose signals call for it (FOLLOWS).
// Researched and checked against each source on 2026-12-10; see docs/clinical-rules.md.
// minAge, maxAge, sex and unless (a condition already diagnosed) state who a card applies to.

export const CARE_SOURCES = [
  {
    "id": "hhs-activity-2e-summary",
    "short": "Physical Activity Guidelines for Americans, 2nd edition",
    "title": "Physical Activity Guidelines for Americans, 2nd edition — Executive Summary",
    "publisher": "U.S. Department of Health and Human Services",
    "year": 2018,
    "url": "https://odphp.health.gov/sites/default/files/2019-10/PAG_ExecutiveSummary.pdf"
  },
  {
    "id": "hhs-activity-2e-highlights",
    "short": "Top 10 Things to Know About the Second Edition of the Physical Activit",
    "title": "Top 10 Things to Know About the Second Edition of the Physical Activity Guidelines for Americans",
    "publisher": "U.S. Department of Health and Human Services",
    "year": 2025,
    "url": "https://odphp.health.gov/our-work/nutrition-physical-activity/physical-activity-guidelines/current-guidelines/top-10-things-know"
  },
  {
    "id": "dga-2020-2025",
    "short": "Dietary Guidelines for Americans, 2020–2025, 9th edition",
    "title": "Dietary Guidelines for Americans, 2020–2025, 9th edition",
    "publisher": "U.S. Department of Agriculture and U.S. Department of Health and Human Services",
    "year": 2020,
    "url": "https://www.dietaryguidelines.gov/sites/default/files/2021-03/Dietary_Guidelines_for_Americans-2020-2025.pdf"
  },
  {
    "id": "dga-2020-2025-summary",
    "short": "Dietary Guidelines for Americans, 2020–2025",
    "title": "Dietary Guidelines for Americans, 2020–2025 — Executive Summary",
    "publisher": "U.S. Department of Agriculture and U.S. Department of Health and Human Services",
    "year": 2020,
    "url": "https://www.dietaryguidelines.gov/sites/default/files/2021-03/DGA_2020-2025_ExecutiveSummary_English.pdf"
  },
  {
    "id": "nhlbi-dash",
    "short": "DASH Eating Plan",
    "title": "DASH Eating Plan",
    "publisher": "National Heart, Lung, and Blood Institute",
    "year": 2026,
    "url": "https://www.nhlbi.nih.gov/health/dash-eating-plan"
  },
  {
    "id": "nhlbi-following-dash",
    "short": "Following DASH",
    "title": "Following DASH",
    "publisher": "National Heart, Lung, and Blood Institute",
    "year": 2026,
    "url": "https://www.nhlbi.nih.gov/health/dash/following-dash"
  },
  {
    "id": "acs-cancer-prevention-2020",
    "short": "American Cancer Society guideline for diet and physical activity for c",
    "title": "American Cancer Society guideline for diet and physical activity for cancer prevention",
    "publisher": "American Cancer Society",
    "year": 2020,
    "url": "https://acsjournals.onlinelibrary.wiley.com/doi/10.3322/caac.21591"
  },
  {
    "id": "cdc-quit-smoking",
    "short": "How to Quit Smoking",
    "title": "How to Quit Smoking",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2024,
    "url": "https://www.cdc.gov/tobacco/about/how-to-quit.html"
  },
  {
    "id": "cdc-smokefree-home",
    "short": "Preventing Exposure to Secondhand Smoke in the Home",
    "title": "Preventing Exposure to Secondhand Smoke in the Home",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2024,
    "url": "https://www.cdc.gov/tobacco/secondhand-smoke/home.html"
  },
  {
    "id": "uspstf-hypertension-2021",
    "short": "Hypertension in Adults: Screening",
    "title": "Hypertension in Adults: Screening",
    "publisher": "U.S. Preventive Services Task Force",
    "year": 2021,
    "url": "https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/hypertension-in-adults-screening/"
  },
  {
    "id": "aha-home-blood-pressure",
    "short": "Home Blood Pressure Monitoring",
    "title": "Home Blood Pressure Monitoring",
    "publisher": "American Heart Association",
    "year": 2025,
    "url": "https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/monitoring-your-blood-pressure-at-home"
  },
  {
    "id": "ada-2026-s6",
    "short": "6. Glycemic Goals, Hypoglycemia, and Hyperglycemic Crises: Standards o",
    "title": "6. Glycemic Goals, Hypoglycemia, and Hyperglycemic Crises: Standards of Care in Diabetes—2026",
    "publisher": "American Diabetes Association",
    "year": 2026,
    "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC12690178/"
  },
  {
    "id": "nhlbi-cholesterol-diagnosis",
    "short": "Blood Cholesterol",
    "title": "Blood Cholesterol — Diagnosis",
    "publisher": "National Heart, Lung, and Blood Institute",
    "year": 2024,
    "url": "https://www.nhlbi.nih.gov/health/blood-cholesterol/diagnosis"
  },
  {
    "id": "cdc-familial-hypercholesterolemia",
    "short": "About Familial Hypercholesterolemia",
    "title": "About Familial Hypercholesterolemia",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2025,
    "url": "https://www.cdc.gov/heart-disease-family-history/about/about-familial-hypercholesterolemia.html"
  },
  {
    "id": "uspstf-breast-screening-2024",
    "short": "Breast Cancer: Screening",
    "title": "Breast Cancer: Screening",
    "publisher": "U.S. Preventive Services Task Force",
    "year": 2024,
    "url": "https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/breast-cancer-screening"
  },
  {
    "id": "cdc-hereditary-breast-ovarian-counseling",
    "short": "Genetic Counseling for Hereditary Breast and Ovarian Cancer",
    "title": "Genetic Counseling for Hereditary Breast and Ovarian Cancer",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2026,
    "url": "https://www.cdc.gov/breast-ovarian-cancer-hereditary/genetic-counseling/index.html"
  },
  {
    "id": "cdc-lynch-counseling",
    "short": "Genetic Counseling for Lynch Syndrome",
    "title": "Genetic Counseling for Lynch Syndrome",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2026,
    "url": "https://www.cdc.gov/colorectal-cancer-hereditary/genetic-counseling/index.html"
  },
  {
    "id": "nci-inherited-cancer-testing",
    "short": "Genetic Testing for Inherited Cancer Risk",
    "title": "Genetic Testing for Inherited Cancer Risk",
    "publisher": "National Cancer Institute",
    "year": 2024,
    "url": "https://www.cancer.gov/about-cancer/causes-prevention/genetics/genetic-testing-fact-sheet"
  },
  {
    "id": "asa-be-fast",
    "short": "Let’s Talk About B.E. F.A.S.T.",
    "title": "Let’s Talk About B.E. F.A.S.T.",
    "publisher": "American Stroke Association, a division of the American Heart Association",
    "year": 2026,
    "url": "https://www.stroke.org/en/help-and-support/resource-library/lets-talk-about-stroke/be-fast"
  },
  {
    "id": "cdc-heart-attack-symptoms",
    "short": "About Heart Attack Symptoms, Risk, and Recovery",
    "title": "About Heart Attack Symptoms, Risk, and Recovery",
    "publisher": "Centers for Disease Control and Prevention",
    "year": 2024,
    "url": "https://www.cdc.gov/heart-disease/about/heart-attack.html"
  }
];

export const ADVICE = [
  {
    "id": "move-during-the-day",
    "kind": "activity",
    "title": "Break up time spent sitting",
    "text": "A short walk can break up a long stretch of sitting. Adults can talk with a clinician about ways to move more during the day.",
    "audience": "everyone",
    "cadence": null,
    "pose": "walk",
    "conditions": [
      {
        "id": "hypertension",
        "when": "both"
      },
      {
        "id": "type2-diabetes",
        "when": "both"
      },
      {
        "id": "heart-disease",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "hhs-activity-2e-summary",
    "quote": "move more and sit less throughout the day",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "weekly-brisk-walking",
    "kind": "activity",
    "title": "Make time for brisk walking",
    "text": "Adults can aim for 150 to 300 minutes of brisk walking or another activity that takes about the same effort each week. People who are getting started can talk with a clinician about a pace that fits.",
    "audience": "everyone",
    "cadence": "each week",
    "pose": "walk",
    "conditions": [
      {
        "id": "hypertension",
        "when": "both"
      },
      {
        "id": "type2-diabetes",
        "when": "both"
      },
      {
        "id": "ascvd",
        "when": "at-risk"
      },
      {
        "id": "stroke",
        "when": "at-risk"
      },
      {
        "id": "breast-cancer",
        "when": "at-risk"
      },
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      },
      {
        "id": "endometrial-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "hhs-activity-2e-highlights",
    "quote": "150 to 300 minutes of moderate-intensity aerobic activity, like brisk walking",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "strengthen-major-muscles",
    "kind": "activity",
    "title": "Include strength exercises",
    "text": "Adults can work the major muscle groups, including the legs, back and arms, on at least two days a week. They can talk with a clinician about exercises that fit their strength and mobility.",
    "audience": "everyone",
    "cadence": "at least 2 days a week",
    "pose": "strength",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "both"
      },
      {
        "id": "hypertension",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "hhs-activity-2e-summary",
    "quote": "all major muscle groups on 2 or more days a week",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "practice-balance",
    "kind": "activity",
    "title": "Include balance practice as an older adult",
    "text": "Alongside walking and strength exercises, older adults can include balance practice each week. They can talk with a clinician about a safe way to start.",
    "audience": "everyone",
    "cadence": "each week",
    "pose": "balance",
    "conditions": [],
    "followsRules": [],
    "source": "hhs-activity-2e-summary",
    "quote": "activity that includes balance training",
    "accessed": "2026-12-10",
    "minAge": 65
  },
  {
    "id": "vary-the-vegetables",
    "kind": "eating",
    "title": "Vary the vegetables in everyday meals",
    "text": "Dark green vegetables, orange vegetables, beans and lentils all count. Families can talk with a clinician about ways to bring more variety to meals using foods they already enjoy.",
    "audience": "everyone",
    "cadence": null,
    "pose": "plate",
    "conditions": [
      {
        "id": "hypertension",
        "when": "both"
      },
      {
        "id": "type2-diabetes",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "dga-2020-2025",
    "quote": "Vegetables of all types—dark green; red and orange; beans, peas, and lentils",
    "accessed": "2026-12-10"
  },
  {
    "id": "choose-whole-grains",
    "kind": "eating",
    "title": "Make at least half of grains whole grains",
    "text": "Choosing oatmeal, brown rice or whole-wheat bread can make at least half of the grains in a day's meals whole grains. Families can talk with a clinician about swaps that fit their usual meals.",
    "audience": "everyone",
    "cadence": null,
    "pose": "plate",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "both"
      },
      {
        "id": "high-cholesterol",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "dga-2020-2025",
    "quote": "Grains, at least half of which are whole grain",
    "accessed": "2026-12-10"
  },
  {
    "id": "limit-sodium",
    "kind": "limit",
    "title": "Check the daily sodium limit",
    "text": "The 2020–2025 food guide set an adult limit of less than 2,300 milligrams of sodium a day. Sodium is part of salt. Adults can talk with a clinician about a daily limit that fits their health needs.",
    "audience": "everyone",
    "cadence": "per day",
    "pose": "limit",
    "conditions": [
      {
        "id": "hypertension",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "dga-2020-2025-summary",
    "quote": "Sodium—Less than 2,300 milligrams per day",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "limit-added-sugars",
    "kind": "limit",
    "title": "Keep added sugars in view",
    "text": "The 2020–2025 food guide advised adults to keep added sugars below 10% of daily calories. Adults can talk with a clinician about where to start, such as choosing an unsweetened drink.",
    "audience": "everyone",
    "cadence": "per day",
    "pose": "limit",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "dga-2020-2025-summary",
    "quote": "Added sugars—Less than 10 percent of calories per day",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "limit-saturated-fat",
    "kind": "limit",
    "title": "Check how much saturated fat is in everyday foods",
    "text": "The 2020–2025 food guide advised adults to keep saturated fat below 10% of daily calories. Adults can talk with a clinician about which foods contribute most to that total.",
    "audience": "everyone",
    "cadence": "per day",
    "pose": "limit",
    "conditions": [
      {
        "id": "high-cholesterol",
        "when": "both"
      },
      {
        "id": "heart-disease",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "dga-2020-2025-summary",
    "quote": "Saturated fat—Less than 10 percent of calories per day",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "dash-meals",
    "kind": "eating",
    "title": "Build meals around foods that help blood pressure",
    "text": "Dietary Approaches to Stop Hypertension (DASH) is an eating plan for high blood pressure. It includes vegetables, fruit, whole grains, beans and fish. People with high blood pressure can talk with a clinician about trying it.",
    "audience": "diagnosed",
    "cadence": null,
    "pose": "plate",
    "conditions": [
      {
        "id": "hypertension",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "nhlbi-dash",
    "quote": "Eating vegetables, fruits, and whole grains",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "dash-sodium-choices",
    "kind": "limit",
    "title": "Discuss a sodium goal for high blood pressure",
    "text": "The Dietary Approaches to Stop Hypertension eating plan has two daily sodium limits, 2,300 or 1,500 milligrams. Adults with high blood pressure can talk with a clinician about which level fits their needs.",
    "audience": "diagnosed",
    "cadence": "per day",
    "pose": "limit",
    "conditions": [
      {
        "id": "hypertension",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "nhlbi-following-dash",
    "quote": "The DASH eating plan has a sodium limit of either 2,300 mg or 1,500 mg per day.",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "swap-red-meat",
    "kind": "eating",
    "title": "Choose beans or fish more often than red meat",
    "text": "For colorectal cancer prevention, meals can feature beans, fish or poultry more often than beef or pork. Families can talk with a clinician about a swap that works for a favorite meal.",
    "audience": "everyone",
    "cadence": null,
    "pose": "plate",
    "conditions": [
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "acs-cancer-prevention-2020",
    "quote": "fish, poultry, and beans more so than red (unprocessed) meat",
    "accessed": "2026-12-10"
  },
  {
    "id": "limit-processed-meat",
    "kind": "limit",
    "title": "Eat processed meat sparingly",
    "text": "Keeping bacon, hot dogs and deli meats occasional, or leaving them out, is one way to eat for colorectal cancer prevention. Families can talk with a clinician about other sandwich fillings or breakfast foods.",
    "audience": "everyone",
    "cadence": null,
    "pose": "limit",
    "conditions": [
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "acs-cancer-prevention-2020",
    "quote": "processed meat products, to do so sparingly",
    "accessed": "2026-12-10"
  },
  {
    "id": "skip-alcohol",
    "kind": "limit",
    "title": "Choose alcohol-free drinks for cancer prevention",
    "text": "Avoiding alcohol helps prevent cancers including breast and colorectal cancer. Adults can talk with a clinician about drinking less or choosing alcohol-free drinks.",
    "audience": "everyone",
    "cadence": null,
    "pose": "limit",
    "conditions": [
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      },
      {
        "id": "breast-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "acs-cancer-prevention-2020",
    "quote": "It is best not to drink alcohol.",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "get-help-quitting-smoking",
    "kind": "habit",
    "title": "Make a plan to quit smoking",
    "text": "People who smoke can talk with a clinician about a quit plan. A quit coach can help them plan for cravings and for times when stress makes quitting harder.",
    "audience": "everyone",
    "cadence": null,
    "pose": "care",
    "conditions": [
      {
        "id": "heart-disease",
        "when": "both"
      },
      {
        "id": "stroke",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "cdc-quit-smoking",
    "quote": "Counseling can also prepare you to cope with stress, urges to smoke, and other issues when trying to quit.",
    "accessed": "2026-12-10",
    "minAge": 18
  },
  {
    "id": "keep-home-and-car-smokefree",
    "kind": "habit",
    "title": "Keep the home and car smoke-free",
    "text": "Keeping smoke out of the home and car protects people who would otherwise breathe it in. Families can talk with a clinician about how to make shared spaces smoke-free.",
    "audience": "everyone",
    "cadence": null,
    "pose": "care",
    "conditions": [
      {
        "id": "heart-disease",
        "when": "both"
      },
      {
        "id": "stroke",
        "when": "both"
      }
    ],
    "followsRules": [],
    "source": "cdc-smokefree-home",
    "quote": "do not smoke or let anyone smoke in your home or car",
    "accessed": "2026-12-10"
  },
  {
    "id": "screen-blood-pressure",
    "kind": "screening",
    "title": "Check blood pressure at routine visits",
    "text": "Adults 18 or older without diagnosed high blood pressure can talk with a clinician about a check in the office. If a reading is high, measurements at home or with a portable monitor can help confirm the diagnosis.",
    "audience": "everyone",
    "cadence": null,
    "pose": "pressure",
    "conditions": [
      {
        "id": "hypertension",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "uspstf-hypertension-2021",
    "quote": "measurements outside of the clinical setting for diagnostic confirmation",
    "accessed": "2026-12-10",
    "minAge": 18,
    "unless": [
      "hypertension"
    ]
  },
  {
    "id": "annual-blood-pressure-screen",
    "kind": "screening",
    "title": "Discuss a yearly blood pressure check",
    "text": "From age 40, adults without diagnosed high blood pressure can talk with a clinician about a yearly check. A yearly check may also suit younger adults at increased risk, such as those with readings near the high range.",
    "audience": "everyone",
    "cadence": "every year from age 40 or for adults at increased risk",
    "pose": "calendar",
    "conditions": [
      {
        "id": "hypertension",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "uspstf-hypertension-2021",
    "quote": "every year in adults 40 years or older and in adults at increased risk",
    "accessed": "2026-12-10",
    "minAge": 40,
    "unless": [
      "hypertension"
    ]
  },
  {
    "id": "choose-a-blood-pressure-cuff",
    "kind": "check",
    "title": "Choose a home blood pressure monitor that fits",
    "text": "For home checks, an automatic monitor with a cuff that fits the upper arm is recommended. People with high blood pressure can talk with a clinician about choosing a tested monitor and checking its fit.",
    "audience": "diagnosed",
    "cadence": null,
    "pose": "pressure",
    "conditions": [
      {
        "id": "hypertension",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "aha-home-blood-pressure",
    "quote": "an automatic, cuff-style, upper arm (biceps) monitor",
    "accessed": "2026-12-10"
  },
  {
    "id": "rest-before-home-reading",
    "kind": "check",
    "title": "Rest before measuring blood pressure",
    "text": "Before a home reading, sit quietly for at least five minutes, then support the arm at heart level. People with high blood pressure can talk with a clinician about practicing this at a visit.",
    "audience": "diagnosed",
    "cadence": "before each home reading",
    "pose": "pressure",
    "conditions": [
      {
        "id": "hypertension",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "aha-home-blood-pressure",
    "quote": "at least five minutes of quiet rest",
    "accessed": "2026-12-10"
  },
  {
    "id": "record-two-home-readings",
    "kind": "check",
    "title": "Record two blood pressure readings",
    "text": "At each home check, take two readings one minute apart and write down both numbers. People with high blood pressure can talk with a clinician about what the record shows over time.",
    "audience": "diagnosed",
    "cadence": "at each home check",
    "pose": "pressure",
    "conditions": [
      {
        "id": "hypertension",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "aha-home-blood-pressure",
    "quote": "take two readings one minute apart",
    "accessed": "2026-12-10"
  },
  {
    "id": "discuss-earlier-blood-sugar-testing",
    "kind": "screening",
    "title": "Discuss an earlier blood sugar test",
    "text": "Adults with overweight or obesity can talk with a clinician about a fasting blood sugar test before age 35 if a parent, sibling or child has diabetes or if they have polycystic ovary syndrome.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "doctor",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "at-risk"
      },
      {
        "id": "pcos",
        "when": "diagnosed"
      }
    ],
    "followsRules": [
      "t2d-fdr"
    ],
    "source": "ada-2026-s2",
    "quote": "Testing should be considered in adults with overweight or obesity",
    "accessed": "2026-12-10",
    "minAge": 18,
    "maxAge": 34,
    "unless": [
      "type2-diabetes"
    ]
  },
  {
    "id": "begin-diabetes-screening",
    "kind": "screening",
    "title": "Discuss diabetes screening by age 35",
    "text": "Adults who have never been tested for type 2 diabetes can talk with a clinician about starting blood sugar checks by age 35. Some adults qualify for earlier testing.",
    "audience": "everyone",
    "cadence": "by age 35 if not tested earlier",
    "pose": "calendar",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "ada-2026-s2",
    "quote": "For all other people, testing should begin at age 35 years.",
    "accessed": "2026-12-10",
    "minAge": 18,
    "unless": [
      "type2-diabetes"
    ]
  },
  {
    "id": "review-average-blood-sugar",
    "kind": "check",
    "title": "Review average blood sugar with an A1C test",
    "text": "An A1C blood test shows average blood sugar over about two to three months. Adults with diabetes whose levels stay in their goal range can talk with a clinician about having the test twice a year.",
    "audience": "diagnosed",
    "cadence": "twice a year if blood sugar stays in the agreed range",
    "pose": "calendar",
    "conditions": [
      {
        "id": "type2-diabetes",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "ada-2026-s6",
    "quote": "who have achieved and are maintaining glucose levels within their goal range may only need A1C testing twice a year.",
    "accessed": "2026-12-10"
  },
  {
    "id": "review-ldl-cholesterol",
    "kind": "check",
    "title": "Review the cholesterol that can build up in arteries",
    "text": "A blood test measures low-density lipoprotein (LDL) cholesterol, the kind that can build up in arteries. People with high cholesterol can talk with a clinician about their result and what level to aim for.",
    "audience": "diagnosed",
    "cadence": null,
    "pose": "doctor",
    "conditions": [
      {
        "id": "high-cholesterol",
        "when": "diagnosed"
      },
      {
        "id": "fh",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "nhlbi-cholesterol-diagnosis",
    "quote": "the main source of cholesterol buildup and blockages",
    "accessed": "2026-12-10"
  },
  {
    "id": "cholesterol-and-family-heart-history",
    "kind": "screening",
    "title": "Bring family heart history to a cholesterol check",
    "text": "When heart disease or stroke happened early in the family, relatives can talk with a clinician about when to get a cholesterol blood test. The timing can depend on age and family history.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "calendar",
    "conditions": [
      {
        "id": "ascvd",
        "when": "at-risk"
      },
      {
        "id": "heart-disease",
        "when": "at-risk"
      },
      {
        "id": "stroke",
        "when": "at-risk"
      },
      {
        "id": "high-cholesterol",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "ascvd-premature-fdr"
    ],
    "source": "nhlbi-cholesterol-diagnosis",
    "quote": "depends on your age, risk factors, and family history of high blood cholesterol or cardiovascular diseases",
    "accessed": "2026-12-10"
  },
  {
    "id": "inherited-cholesterol-screen",
    "kind": "screening",
    "title": "Discuss a cholesterol test when high levels run in families",
    "text": "When a relative has familial hypercholesterolemia, an inherited form of high cholesterol, family members who have never had their cholesterol checked can talk with a clinician about a blood test.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "doctor",
    "conditions": [
      {
        "id": "fh",
        "when": "at-risk"
      },
      {
        "id": "high-cholesterol",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "cascade-fh"
    ],
    "source": "cdc-familial-hypercholesterolemia",
    "quote": "have not had your cholesterol screened, your healthcare provider may order lipid screening",
    "accessed": "2026-12-10",
    "unless": [
      "fh",
      "high-cholesterol"
    ]
  },
  {
    "id": "family-colonoscopy-timing",
    "kind": "screening",
    "title": "When to check the colon for cancer with a colonoscopy",
    "text": "If a parent, sibling or child had colorectal cancer before 60, or two or more had it at any age, talk with a clinician about colonoscopy every 5 years, starting at 40 or 10 years before the youngest diagnosis, whichever comes first.",
    "audience": "at-risk",
    "cadence": "every 5 years for this family pattern",
    "pose": "calendar",
    "conditions": [
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "crc-fdr"
    ],
    "source": "usmstf-2017",
    "quote": "colonoscopy every 5 years, beginning 10 years before the age at diagnosis of the youngest affected relative or age 40, whichever is earlier.",
    "accessed": "2026-12-10",
    "unless": [
      "colorectal-cancer",
      "lynch"
    ]
  },
  {
    "id": "routine-mammograms",
    "kind": "screening",
    "title": "Discuss mammograms from ages 40 to 74",
    "text": "For routine screening, people assigned female at birth can talk with a clinician about a mammogram (breast X-ray) every two years from ages 40 to 74. Past breast cancer or another high-risk history calls for a different plan.",
    "audience": "everyone",
    "cadence": "every 2 years at ages 40 to 74 for routine screening",
    "pose": "calendar",
    "conditions": [
      {
        "id": "breast-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [],
    "source": "uspstf-breast-screening-2024",
    "quote": "Screen women aged 40 to 74 with a mammogram every 2 years.",
    "accessed": "2026-12-10",
    "sex": "f",
    "minAge": 40,
    "maxAge": 74,
    "unless": [
      "breast-cancer",
      "hboc"
    ]
  },
  {
    "id": "counseling-for-breast-ovarian-history",
    "kind": "care",
    "title": "Discuss inherited breast and ovarian cancer",
    "text": "When breast or ovarian cancer runs in a family, relatives can talk with a clinician about seeing a genetic counselor. This specialist can explain whether an inherited gene change might be involved and what testing could show.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "listen",
    "conditions": [
      {
        "id": "hboc",
        "when": "at-risk"
      },
      {
        "id": "breast-cancer",
        "when": "at-risk"
      },
      {
        "id": "ovarian-cancer",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "hboc-fhs7",
      "cascade-hboc"
    ],
    "source": "cdc-hereditary-breast-ovarian-counseling",
    "quote": "with specific patterns of breast, ovarian, tubal, or peritoneal cancer in their family history consider genetic counseling",
    "accessed": "2026-12-10"
  },
  {
    "id": "counseling-for-lynch-syndrome",
    "kind": "care",
    "title": "Discuss genetic counseling for Lynch syndrome",
    "text": "When Lynch syndrome is known or suspected in a family, relatives can talk with a clinician about genetic counseling. A counselor can explain this inherited condition and help the family decide about testing.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "listen",
    "conditions": [
      {
        "id": "lynch",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "lynch-amsterdam-ii",
      "cascade-lynch"
    ],
    "source": "cdc-lynch-counseling",
    "quote": "Genetic counseling can help you and your family make informed decisions about whether genetic testing for Lynch syndrome is right for you.",
    "accessed": "2026-12-10"
  },
  {
    "id": "which-relative-to-test-first",
    "kind": "care",
    "title": "Discuss which relative to test first for inherited cancer",
    "text": "When a pattern of cancers runs in a family, genetic testing usually starts with someone who has had cancer, if possible. Relatives can talk with a clinician about who might be willing to go first.",
    "audience": "at-risk",
    "cadence": null,
    "pose": "magnifier",
    "conditions": [
      {
        "id": "colorectal-cancer",
        "when": "at-risk"
      },
      {
        "id": "endometrial-cancer",
        "when": "at-risk"
      },
      {
        "id": "lynch",
        "when": "at-risk"
      },
      {
        "id": "hboc",
        "when": "at-risk"
      }
    ],
    "followsRules": [
      "lynch-amsterdam-ii",
      "hboc-fhs7"
    ],
    "source": "nci-inherited-cancer-testing",
    "quote": "when possible, genetic counseling and testing for a hereditary cancer syndrome begin with a family member who has had cancer.",
    "accessed": "2026-12-10"
  },
  {
    "id": "sharing-an-inherited-diagnosis",
    "kind": "care",
    "title": "Decide how to share a genetic test report",
    "text": "After an inherited condition is confirmed, people can talk with a clinician about sharing their genetic test report, if they have one. A copy can help relatives who want to discuss testing with a genetic counselor.",
    "audience": "diagnosed",
    "cadence": null,
    "pose": "care",
    "conditions": [
      {
        "id": "fh",
        "when": "diagnosed"
      },
      {
        "id": "hboc",
        "when": "diagnosed"
      },
      {
        "id": "lynch",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "fh-contact-v1",
    "quote": "Providing a copy of your genetic test report for your family members to take to a genetic counselor",
    "accessed": "2026-12-10"
  },
  {
    "id": "family-stroke-warning-signs",
    "kind": "care",
    "title": "When a parent, full sibling or child has had a stroke",
    "text": "BE FAST stands for Balance loss, Eye changes, Face droop, Arm weakness, Speech trouble and Time to call. For any sudden sign, call emergency services now (911 in the United States). Families can talk with a clinician in advance.",
    "audience": "family",
    "cadence": null,
    "pose": "wave",
    "conditions": [
      {
        "id": "stroke",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "asa-be-fast",
    "quote": "Balance Loss E – Eye (Vision) Changes F – Face Drooping A – Arm Weakness S – Speech Difficulty T – Time to Call 911",
    "accessed": "2026-12-10"
  },
  {
    "id": "family-heart-attack-warning-signs",
    "kind": "care",
    "title": "When a parent, full sibling or child has had a heart attack",
    "text": "Chest pressure, trouble breathing or pain in the jaw, back or arm can signal a heart attack. Call emergency services now (911 in the United States) if one is suspected. Families can talk with a clinician about the signs in advance.",
    "audience": "family",
    "cadence": null,
    "pose": "wave",
    "conditions": [
      {
        "id": "heart-disease",
        "when": "diagnosed"
      }
    ],
    "followsRules": [],
    "source": "cdc-heart-attack-symptoms",
    "quote": "chest pain or discomfort; shortness of breath; pain in the jaw, neck, back, arm, or shoulder",
    "accessed": "2026-12-10"
  }
];
