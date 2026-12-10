extends SceneTree
# Infrastructure-only test: every accepted GLB must load as a scene and instantiate a mesh.
# No Blender, gameplay or rendering quality claims.
func _initialize() -> void:
	call_deferred("_run")

func _has_mesh(node: Node) -> bool:
	if node is MeshInstance3D and node.mesh != null:
		return true
	for child in node.get_children():
		if _has_mesh(child):
			return true
	return false

func _run() -> void:
	var base := "res://assets/imported"
	var count := 0
	if DirAccess.dir_exists_absolute(base):
		var root_dir := DirAccess.open(base)
		if root_dir == null:
			push_error("Cannot open asset directory")
			quit(1)
			return
		for asset_id in root_dir.get_directories():
			var asset_dir := DirAccess.open(base.path_join(asset_id))
			if asset_dir == null:
				push_error("Cannot open asset " + asset_id)
				quit(1)
				return
			for version in asset_dir.get_directories():
				var path := base.path_join(asset_id).path_join(version).path_join("model.glb")
				if not FileAccess.file_exists(path):
					push_error("Missing asset: " + path)
					quit(1)
					return
				var packed := ResourceLoader.load(path, "PackedScene") as PackedScene
				if packed == null:
					push_error("Cannot load asset: " + path)
					quit(1)
					return
				var instance := packed.instantiate()
				if instance == null:
					push_error("Cannot instantiate asset: " + path)
					quit(1)
					return
				var valid := _has_mesh(instance)
				instance.free()
				if not valid:
					push_error("Asset contains no mesh instance: " + path)
					quit(1)
					return
				count += 1
	print("Imported asset scene count: ", count)
	print("ASHEN_TEST_PASS")
	quit(0)
