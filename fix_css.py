content = open('D:/Padimate/frontend/src/pages/studyverse/AssignmentGenerator.jsx', 'r', encoding='utf-8').read()

# Find the broken map block and fix it
# Current broken state (lines 256-260):
#   {size}
#   </button>
#   ))}
#   }
#   </div>
# Correct state:
#   {size}
#   </button>
#   )
#   })
#   </div>

old = '''                            {size}
                          </button>
                        ))
                        })
                      </div>'''

new = '''                            {size}
                          </button>
                        )
                      })
                      </div>'''

if old in content:
    content = content.replace(old, new, 1)
    print('Fixed successfully')
else:
    print('Pattern not found')
    lines = content.split('\n')
    for i in range(253, 266):
        print(f'{i+1}: {repr(lines[i])}')

with open('D:/Padimate/frontend/src/pages/studyverse/AssignmentGenerator.jsx', 'w', encoding='utf-8') as f:
    f.write(content)
