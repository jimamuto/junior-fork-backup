fn main() {
    println!("cargo:rerun-if-changed=junior.ico");
    println!("cargo:rerun-if-changed=junior.rc");
    embed_resource::compile("junior.rc", embed_resource::NONE)
        .manifest_required()
        .expect("Could not embed the Junior window icon");
}
