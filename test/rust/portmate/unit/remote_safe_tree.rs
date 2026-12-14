use super::*;

#[test]
fn remote_tree_parent_replacement_does_not_delete_or_plan_outside_files() {
    let harness = r#"
import json, os, pathlib, sys, tempfile
namespace = {'__name__': 'tree_regression'}
exec(sys.argv[1], namespace)
for action in ('plan', 'delete'):
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        selected, saved, outside = root/'selected', root/'saved', root/'outside'
        selected.mkdir(); outside.mkdir()
        (selected/'victim').write_text('selected')
        (outside/'victim').write_text('outside')
        def race(path):
            if path == str(selected):
                selected.rename(saved)
                selected.symlink_to(outside, target_is_directory=True)
        try:
            namespace['run'](action, [str(selected)], race)
            raise AssertionError('changed directory was accepted')
        except RuntimeError:
            pass
        assert (outside/'victim').read_text() == 'outside'
with tempfile.TemporaryDirectory() as tmp:
    selected = pathlib.Path(tmp)/'normal'; selected.mkdir()
    (selected/'payload').write_text('data')
    assert namespace['run']('plan', [str(selected)])['files'][0]['size'] == 4
    namespace['run']('delete', [str(selected)])
    assert not selected.exists()
"#;
    let result = Command::new("python3")
        .args(["-I", "-c", harness, REMOTE_SAFE_TREE_SCRIPT])
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
}

#[test]
fn remote_download_explains_non_directory_and_symbolic_link_parents() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().canonicalize().unwrap();
    let real = root.join("real directory");
    fs::create_dir(&real).unwrap();
    fs::write(real.join("firmware.bin"), b"test image").unwrap();
    let file_parent = root.join("regular file");
    fs::write(&file_parent, b"test file").unwrap();
    let link_parent = root.join("linked directory");
    std::os::unix::fs::symlink(&real, &link_parent).unwrap();

    for (parent, diagnostic) in [
        (file_parent, "Not a directory"),
        (
            link_parent,
            "is a symbolic link. Open the target directory directly",
        ),
    ] {
        let request = serde_json::to_string(&("plan", [parent.join("firmware.bin")])).unwrap();
        let result = Command::new("python3")
            .args(["-I", "-c", REMOTE_SAFE_TREE_SCRIPT, &request])
            .env("LC_ALL", "C")
            .output()
            .unwrap();
        assert_eq!(result.status.code(), Some(1));
        assert!(result.stdout.is_empty(), "unexpected download plan");
        let error = String::from_utf8(result.stderr).unwrap();
        assert!(error.contains(parent.to_str().unwrap()), "{error}");
        assert!(error.contains(diagnostic), "{error}");
    }
}
