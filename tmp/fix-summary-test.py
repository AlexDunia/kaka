from pathlib import Path
p=Path('C:/Users/HP/kakabackend/tests/Feature/RegistrationAdmissionTest.php')
s=p.read_text().replace("$event->update(['lifecycle_state' => 'completed']);", "$event->forceFill(['lifecycle_state' => 'completed'])->save();")
p.write_text(s)
