// Synthetic output shaped like `gh api graphql` for the PR search query. All names are made up.
export const search = {
  "data": {
    "search": {
      "nodes": [
        {
          "__typename": "PullRequest",
          "number": 101,
          "title": "Add widget export",
          "url": "https://github.com/acme-co/widgets/pull/101",
          "createdAt": "2026-01-04T08:00:00Z",
          "isDraft": false,
          "mergeable": "MERGEABLE",
          "mergeStateStatus": "BLOCKED",
          "isInMergeQueue": false,
          "headRefName": "feat/widget-export",
          "repository": {
            "nameWithOwner": "acme-co/widgets"
          },
          "author": {
            "login": "dev-one"
          },
          "commits": {
            "nodes": [
              {
                "commit": {
                  "messageHeadline": "Step 0",
                  "committedDate": "2026-01-05T09:00:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 1",
                  "committedDate": "2026-01-05T09:01:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 2",
                  "committedDate": "2026-01-05T09:02:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 3",
                  "committedDate": "2026-01-05T09:03:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 4",
                  "committedDate": "2026-01-05T09:04:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 5",
                  "committedDate": "2026-01-05T09:05:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 6",
                  "committedDate": "2026-01-05T09:06:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 7",
                  "committedDate": "2026-01-05T09:07:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 8",
                  "committedDate": "2026-01-05T09:08:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 9",
                  "committedDate": "2026-01-05T09:09:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 10",
                  "committedDate": "2026-01-05T09:10:00Z"
                }
              },
              {
                "commit": {
                  "messageHeadline": "Step 11",
                  "committedDate": "2026-01-05T09:11:00Z"
                }
              }
            ]
          },
          "reviewRequests": {
            "nodes": [
              {
                "requestedReviewer": {
                  "__typename": "User",
                  "login": "octo-reviewer",
                  "name": "Octo Reviewer"
                }
              }
            ]
          },
          "latestReviews": {
            "nodes": [
              {
                "author": {
                  "login": "greptile-apps"
                },
                "state": "COMMENTED",
                "body": "Confidence 3/5: two issues found.\n\nMore detail below.",
                "submittedAt": "2026-01-05T09:30:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "state": "APPROVED",
                "body": "",
                "submittedAt": "2026-01-05T09:40:00Z"
              },
              {
                "author": {
                  "login": "qa-bot-human"
                },
                "state": "CHANGES_REQUESTED",
                "body": "Needs tests",
                "submittedAt": "2026-01-05T09:45:00Z"
              }
            ]
          },
          "reviewThreads": {
            "nodes": [
              {
                "isResolved": false,
                "comments": {
                  "nodes": [
                    {
                      "author": {
                        "login": "greptile-apps"
                      },
                      "body": "Null check missing here.\nDetails.",
                      "path": "src/export.ts",
                      "line": 42,
                      "url": "https://github.com/acme-co/widgets/pull/101#discussion_r1"
                    }
                  ]
                }
              },
              {
                "isResolved": true,
                "comments": {
                  "nodes": [
                    {
                      "author": {
                        "login": "greptile-apps"
                      },
                      "body": "Resolved nit",
                      "path": "src/export.ts",
                      "line": 7,
                      "url": "https://github.com/acme-co/widgets/pull/101#discussion_r2"
                    }
                  ]
                }
              },
              {
                "isResolved": false,
                "comments": {
                  "nodes": [
                    {
                      "author": {
                        "login": "qa-bot-human"
                      },
                      "body": "Please add a test",
                      "path": "src/export.test.ts",
                      "line": 3,
                      "url": "https://github.com/acme-co/widgets/pull/101#discussion_r3"
                    }
                  ]
                }
              }
            ]
          },
          "comments": {
            "nodes": [
              {
                "author": {
                  "login": "greptile-apps"
                },
                "body": "Review summary",
                "createdAt": "2026-01-05T09:31:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 0\nsecond line",
                "createdAt": "2026-01-05T09:40:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 1\nsecond line",
                "createdAt": "2026-01-05T09:41:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 2\nsecond line",
                "createdAt": "2026-01-05T09:42:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 3\nsecond line",
                "createdAt": "2026-01-05T09:43:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 4\nsecond line",
                "createdAt": "2026-01-05T09:44:00Z"
              },
              {
                "author": {
                  "login": "dev-two"
                },
                "body": "Comment 5\nsecond line",
                "createdAt": "2026-01-05T09:45:00Z"
              }
            ]
          },
          "timelineItems": {
            "nodes": [
              {
                "createdAt": "2026-01-04T09:00:00Z"
              },
              {
                "createdAt": "2026-01-05T09:50:00Z"
              }
            ]
          },
          "rollup": {
            "nodes": [
              {
                "commit": {
                  "statusCheckRollup": {
                    "contexts": {
                      "nodes": [
                        {
                          "__typename": "CheckRun",
                          "name": "lint",
                          "status": "COMPLETED",
                          "conclusion": "SUCCESS",
                          "startedAt": "2026-01-05T10:01:00Z",
                          "completedAt": "2026-01-05T10:02:10Z",
                          "detailsUrl": "https://github.com/acme-co/widgets/actions/runs/1/job/11",
                          "checkSuite": {
                            "app": {
                              "slug": "github-actions",
                              "name": "github-actions"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        },
                        {
                          "__typename": "CheckRun",
                          "name": "unit tests",
                          "status": "COMPLETED",
                          "conclusion": "FAILURE",
                          "startedAt": "2026-01-05T10:01:00Z",
                          "completedAt": "2026-01-05T10:06:30Z",
                          "detailsUrl": "https://github.com/acme-co/widgets/actions/runs/1/job/12",
                          "checkSuite": {
                            "app": {
                              "slug": "github-actions",
                              "name": "github-actions"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        },
                        {
                          "__typename": "CheckRun",
                          "name": "build (blacksmith-4vcpu)",
                          "status": "COMPLETED",
                          "conclusion": "SUCCESS",
                          "startedAt": "2026-01-05T10:01:05Z",
                          "completedAt": "2026-01-05T10:04:05Z",
                          "detailsUrl": "https://github.com/acme-co/widgets/actions/runs/1/job/13",
                          "checkSuite": {
                            "app": {
                              "slug": "blacksmith-sh",
                              "name": "Blacksmith"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        },
                        {
                          "__typename": "CheckRun",
                          "name": "e2e",
                          "status": "IN_PROGRESS",
                          "conclusion": null,
                          "startedAt": "2026-01-05T10:03:00Z",
                          "completedAt": null,
                          "detailsUrl": "https://github.com/acme-co/widgets/actions/runs/1/job/14",
                          "checkSuite": {
                            "app": {
                              "slug": "github-actions",
                              "name": "github-actions"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        },
                        {
                          "__typename": "CheckRun",
                          "name": "docs preview",
                          "status": "COMPLETED",
                          "conclusion": "SKIPPED",
                          "startedAt": "2026-01-05T10:01:00Z",
                          "completedAt": "2026-01-05T10:01:02Z",
                          "detailsUrl": "https://github.com/acme-co/widgets/actions/runs/1/job/15",
                          "checkSuite": {
                            "app": {
                              "slug": "github-actions",
                              "name": "github-actions"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        },
                        {
                          "__typename": "StatusContext",
                          "context": "deploy/preview",
                          "state": "SUCCESS",
                          "targetUrl": "https://preview.example.test/1"
                        },
                        {
                          "__typename": "CheckRun",
                          "name": "deploy",
                          "status": "COMPLETED",
                          "conclusion": "SUCCESS",
                          "startedAt": "2026-01-05T10:02:00Z",
                          "completedAt": "2026-01-05T10:03:00Z",
                          "detailsUrl": "https://console.blacksmith.sh/acme-co/jobs/15",
                          "checkSuite": {
                            "app": {
                              "slug": "github-actions",
                              "name": "github-actions"
                            },
                            "workflowRun": {
                              "workflow": {
                                "name": "CI"
                              }
                            }
                          }
                        }
                      ]
                    }
                  }
                }
              }
            ]
          }
        },
        {
          "__typename": "PullRequest",
          "number": 7,
          "title": "Fix pagination",
          "url": "https://github.com/acme-co/api/pull/7",
          "createdAt": "2026-01-03T08:00:00Z",
          "isDraft": true,
          "mergeable": "CONFLICTING",
          "mergeStateStatus": "DIRTY",
          "isInMergeQueue": false,
          "headRefName": "fix/pagination",
          "repository": {
            "nameWithOwner": "acme-co/api"
          },
          "author": {
            "login": "dev-one"
          },
          "commits": {
            "nodes": [
              {
                "commit": {
                  "messageHeadline": "Fix off by one",
                  "committedDate": "2026-01-03T09:00:00Z"
                }
              }
            ]
          },
          "reviewRequests": {
            "nodes": []
          },
          "latestReviews": {
            "nodes": []
          },
          "reviewThreads": {
            "nodes": []
          },
          "comments": {
            "nodes": []
          },
          "timelineItems": {
            "nodes": []
          },
          "rollup": {
            "nodes": [
              {
                "commit": {
                  "statusCheckRollup": null
                }
              }
            ]
          }
        }
      ]
    }
  }
}
