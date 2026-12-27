import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.emberfall.depths"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.emberfall.depths"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

// Copy the web game (index.html + compiled js/) into assets/www before the build
val copyWebAssets = tasks.register<Copy>("copyWebAssets") {
    val projectRoot = project.rootDir.parentFile
    from(File(projectRoot, "index.html"))
    from(File(projectRoot, "js"))
    into(layout.projectDirectory.dir("src/main/assets/www"))
    // Skip the copy if the web files don't exist (e.g. partial checkout)
    onlyIf { File(projectRoot, "index.html").exists() }
}

tasks.named("preBuild") {
    dependsOn(copyWebAssets)
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
